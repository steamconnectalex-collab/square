// Chat attachment draft: shared by selection, paste and drop. No network calls.
function createChatAttachmentDraft({createURL, revokeURL, decode}) {
  const limit = 5;
  const items = [];
  let scope = null, epoch = 0, busy = false, adding = false, nextId = 0, activeBatch = null;
  const snapshot = () => items.map(item => ({...item}));
  function clear() {
    epoch++; adding = false; busy = false; activeBatch = null;
    for (const item of items.splice(0)) revokeURL(item.url);
  }
  function setScope(owner, key) {
    const next = owner && key ? JSON.stringify([owner,key]) : null;
    if (scope !== next) { clear(); scope = next; }
  }
  function validate(file) {
    if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return 'type';
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > (file.type === 'image/gif' ? 3 : 15) * 1024 * 1024) return 'size';
    return null;
  }
  async function add(files) {
    if (!scope || busy || adding) return {accepted:0,rejected:['busy']};
    const generation = epoch;
    const rejected = [];
    let accepted = 0;
    adding = true;
    try {
      for (const file of Array.from(files || [])) {
        if (generation !== epoch) break;
        if (items.length >= limit) { rejected.push('limit'); break; }
        const error = validate(file);
        if (error) { rejected.push(error); continue; }
        let url;
        try {
          url = createURL(file);
          await decode(url);
        } catch {
          if (url) revokeURL(url);
          if (generation === epoch) rejected.push('decode');
          continue;
        }
        if (generation !== epoch) { revokeURL(url); break; }
        items.push({id: ++nextId, file, url});
        accepted++;
      }
      return {accepted:generation === epoch ? accepted : 0,rejected};
    } finally { if (generation === epoch) adding = false; }
  }
  function remove(id) {
    if (busy || adding) return false;
    const index = items.findIndex(item => item.id === id);
    if (index < 0) return false;
    revokeURL(items.splice(index,1)[0].url);
    return true;
  }
  function begin() {
    if (!scope || busy || adding || !items.length) return null;
    busy = true;
    activeBatch = {epoch, items:snapshot()};
    return activeBatch;
  }
  function finish(batch, success) {
    if (!busy || !batch || batch !== activeBatch || batch.epoch !== epoch) return false;
    activeBatch = null;
    if (success) clear(); else busy = false;
    return true;
  }
  return {limit, setScope, add, remove, begin, finish, clear, snapshot, get busy(){return busy || adding;}};
}
if (typeof module !== 'undefined' && module.exports) module.exports = createChatAttachmentDraft;
else window.createChatAttachmentDraft = createChatAttachmentDraft;
