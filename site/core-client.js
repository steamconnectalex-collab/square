(() => {
  'use strict';

  const config = () => window.SQ_CONFIG || {};
  const attachmentsEnabled = () => {
    const c = config();
    return c.CORE_ATTACHMENTS_ENABLED === true
      && typeof c.CORE_API_URL === 'string'
      && /^https:\/\//i.test(c.CORE_API_URL);
  };

  async function uploadAttachment({ apiUrl, token, path, blob, contentType }) {
    if (!attachmentsEnabled()) throw new Error('core_attachments_disabled');
    if (!apiUrl || apiUrl !== config().CORE_API_URL || !token || !path || !blob || !contentType) {
      throw new Error('core_attachment_config_invalid');
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
    const response = await fetch(apiUrl.replace(/\/$/, '') + '/v1/attachments/upload', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        'content-type': contentType,
        'x-attachment-path': path
      },
      body: blob,
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || 'core_attachment_upload_failed');
      error.status = response.status;
      throw error;
    }
    return result;
    } finally { clearTimeout(timeout); }
  }

  window.SQ_CORE = Object.freeze({ attachmentsEnabled, uploadAttachment });
})();
