//! Validação de anexos (imagens, PDF, texto, XML e vídeo) alinhada ao contrato
//! do Supabase Storage. As rotas HTTP devem autenticar o usuário antes de validar
//! o arquivo. A gravação é delegada ao Supabase Storage com o JWT original,
//! preservando as policies RLS.

/// Teto absoluto para qualquer plano (Turbo hoje: 500 MB).
/// O limite real de cada usuário vem da tabela `plan_entitlements` no banco.
pub const MAX_UPLOAD_BYTES: usize = 500 * 1024 * 1024;

/// Limite de segurança usado quando o banco não responde: o do plano gratuito.
pub const FALLBACK_PLAN_LIMIT_BYTES: usize = 25 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageFormat {
    Jpeg,
    Png,
    Webp,
    Gif,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FileKind {
    Image(ImageFormat),
    Pdf,
    Webm,
    Mp4,
    Quicktime,
    Text,
    Xml,
}

impl FileKind {
    pub fn mime_type(self) -> &'static str {
        match self {
            Self::Image(ImageFormat::Jpeg) => "image/jpeg",
            Self::Image(ImageFormat::Png) => "image/png",
            Self::Image(ImageFormat::Webp) => "image/webp",
            Self::Image(ImageFormat::Gif) => "image/gif",
            Self::Pdf => "application/pdf",
            Self::Webm => "video/webm",
            Self::Mp4 => "video/mp4",
            Self::Quicktime => "video/quicktime",
            Self::Text => "text/plain",
            Self::Xml => "application/xml",
        }
    }

    /// Extensão usada no nome do arquivo guardado no Storage.
    pub fn extension(self) -> &'static str {
        match self {
            Self::Image(ImageFormat::Jpeg) => "jpg",
            Self::Image(ImageFormat::Png) => "png",
            Self::Image(ImageFormat::Webp) => "webp",
            Self::Image(ImageFormat::Gif) => "gif",
            Self::Pdf => "pdf",
            Self::Webm => "webm",
            Self::Mp4 => "mp4",
            Self::Quicktime => "mov",
            Self::Text => "txt",
            Self::Xml => "xml",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AttachmentError {
    Empty,
    TooLarge,
    UnsupportedFormat,
    ContentTypeMismatch,
}

/// Converte o limite devolvido pelo banco em bytes, com teto e piso seguros.
/// Valor ausente, zero ou inválido cai no limite gratuito (fechado por padrão).
pub fn clamp_plan_limit(value: Option<u64>) -> usize {
    match value {
        Some(bytes) if bytes > 0 => usize::try_from(bytes)
            .unwrap_or(MAX_UPLOAD_BYTES)
            .min(MAX_UPLOAD_BYTES),
        _ => FALLBACK_PLAN_LIMIT_BYTES,
    }
}

/// Tira parâmetros como `; charset=utf-8` e normaliza para minúsculas.
fn base_mime(declared: &str) -> String {
    declared
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase()
}

fn detect_image(bytes: &[u8]) -> Option<ImageFormat> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some(ImageFormat::Jpeg)
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some(ImageFormat::Png)
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some(ImageFormat::Webp)
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some(ImageFormat::Gif)
    } else {
        None
    }
}

/// Texto puro: UTF-8 válido e sem bytes nulos (um binário quase sempre tem NUL).
fn is_plain_text(bytes: &[u8]) -> bool {
    !bytes.contains(&0) && std::str::from_utf8(bytes).is_ok()
}

/// Começa como XML: opcionalmente tem BOM UTF-8 e espaços, depois `<`.
fn starts_like_xml(bytes: &[u8]) -> bool {
    let body = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    body.iter()
        .find(|byte| !byte.is_ascii_whitespace())
        .is_some_and(|byte| *byte == b'<')
}

fn detect_kind(bytes: &[u8], base: &str) -> Option<FileKind> {
    if let Some(format) = detect_image(bytes) {
        return Some(FileKind::Image(format));
    }
    if bytes.starts_with(b"%PDF-") {
        return Some(FileKind::Pdf);
    }
    if bytes.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        return Some(FileKind::Webm);
    }
    if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" {
        return Some(if &bytes[8..12] == b"qt  " {
            FileKind::Quicktime
        } else {
            FileKind::Mp4
        });
    }
    if !is_plain_text(bytes) {
        return None;
    }
    match base {
        "application/xml" | "text/xml" if starts_like_xml(bytes) => Some(FileKind::Xml),
        "text/plain" => Some(FileKind::Text),
        _ => None,
    }
}

/// Confere tamanho, assinatura binária e Content-Type declarado.
/// Não confia apenas no nome/extensão enviado pelo navegador.
pub fn validate_attachment(
    bytes: &[u8],
    declared_content_type: &str,
    max_bytes: usize,
) -> Result<FileKind, AttachmentError> {
    if bytes.is_empty() {
        return Err(AttachmentError::Empty);
    }
    if bytes.len() > max_bytes {
        return Err(AttachmentError::TooLarge);
    }

    let base = base_mime(declared_content_type);
    let detected = detect_kind(bytes, &base).ok_or(AttachmentError::UnsupportedFormat)?;

    let declared_matches = match detected {
        FileKind::Xml => matches!(base.as_str(), "application/xml" | "text/xml"),
        FileKind::Text => base == "text/plain",
        other => base == other.mime_type(),
    };
    if !declared_matches {
        return Err(AttachmentError::ContentTypeMismatch);
    }

    Ok(detected)
}

#[cfg(test)]
mod tests {
    use super::*;

    const MB: usize = 1024 * 1024;

    #[test]
    fn accepts_supported_images_with_matching_mime() {
        assert_eq!(
            validate_attachment(&[0xFF, 0xD8, 0xFF, 0x00], "image/jpeg", MB),
            Ok(FileKind::Image(ImageFormat::Jpeg))
        );
        assert_eq!(
            validate_attachment(b"\x89PNG\r\n\x1a\nrest", "image/png", MB),
            Ok(FileKind::Image(ImageFormat::Png))
        );
        assert_eq!(
            validate_attachment(b"RIFF0000WEBPdata", "image/webp", MB),
            Ok(FileKind::Image(ImageFormat::Webp))
        );
    }

    #[test]
    fn accepts_gif87a_and_gif89a_with_matching_mime() {
        assert_eq!(
            validate_attachment(b"GIF87a\x00\x00", "image/gif", MB),
            Ok(FileKind::Image(ImageFormat::Gif))
        );
        assert_eq!(
            validate_attachment(b"GIF89a\x00\x00", "image/gif", MB),
            Ok(FileKind::Image(ImageFormat::Gif))
        );
    }

    #[test]
    fn accepts_pdf_video_text_and_xml() {
        assert_eq!(
            validate_attachment(b"%PDF-1.7 corpo", "application/pdf", MB),
            Ok(FileKind::Pdf)
        );
        assert_eq!(
            validate_attachment(b"\x1A\x45\xDF\xA3webm", "video/webm", MB),
            Ok(FileKind::Webm)
        );
        let mp4 = b"\x00\x00\x00\x18ftypisom\x00\x00";
        assert_eq!(validate_attachment(mp4, "video/mp4", MB), Ok(FileKind::Mp4));
        let mov = b"\x00\x00\x00\x14ftypqt  \x00\x00";
        assert_eq!(
            validate_attachment(mov, "video/quicktime", MB),
            Ok(FileKind::Quicktime)
        );
        assert_eq!(
            validate_attachment("olá, mundo".as_bytes(), "text/plain; charset=utf-8", MB),
            Ok(FileKind::Text)
        );
        assert_eq!(
            validate_attachment(b"<?xml version=\"1.0\"?><a/>", "application/xml", MB),
            Ok(FileKind::Xml)
        );
        assert_eq!(
            validate_attachment(b"  <nota/>", "text/xml", MB),
            Ok(FileKind::Xml)
        );
    }

    #[test]
    fn rejects_empty_and_files_over_the_plan_limit() {
        assert_eq!(
            validate_attachment(&[], "image/png", MB),
            Err(AttachmentError::Empty)
        );
        let oversized = vec![0; MB + 1];
        assert_eq!(
            validate_attachment(&oversized, "image/png", MB),
            Err(AttachmentError::TooLarge)
        );
    }

    #[test]
    fn accepts_a_file_exactly_at_the_limit() {
        let mut jpeg = vec![0; MB];
        jpeg[..3].copy_from_slice(&[0xFF, 0xD8, 0xFF]);
        assert_eq!(
            validate_attachment(&jpeg, "image/jpeg", MB),
            Ok(FileKind::Image(ImageFormat::Jpeg))
        );
    }

    #[test]
    fn rejects_unknown_signatures_and_mime_spoofing() {
        assert_eq!(
            validate_attachment(b"not an image", "image/png", MB),
            Err(AttachmentError::UnsupportedFormat)
        );
        assert_eq!(
            validate_attachment(&[0xFF, 0xD8, 0xFF], "image/png", MB),
            Err(AttachmentError::ContentTypeMismatch)
        );
        assert_eq!(
            validate_attachment(b"GIF89a\x00\x00", "image/png", MB),
            Err(AttachmentError::ContentTypeMismatch)
        );
    }

    #[test]
    fn binary_data_never_passes_as_text_or_xml() {
        let binary = [0x00, 0x01, 0x02, 0xFF, 0xFE];
        assert_eq!(
            validate_attachment(&binary, "text/plain", MB),
            Err(AttachmentError::UnsupportedFormat)
        );
        assert_eq!(
            validate_attachment(b"texto solto", "application/xml", MB),
            Err(AttachmentError::UnsupportedFormat)
        );
    }

    #[test]
    fn plan_limit_is_clamped_and_fails_closed() {
        assert_eq!(clamp_plan_limit(None), FALLBACK_PLAN_LIMIT_BYTES);
        assert_eq!(clamp_plan_limit(Some(0)), FALLBACK_PLAN_LIMIT_BYTES);
        assert_eq!(clamp_plan_limit(Some(100 * 1024 * 1024)), 100 * MB);
        assert_eq!(clamp_plan_limit(Some(u64::MAX)), MAX_UPLOAD_BYTES);
    }
}
