document.addEventListener('DOMContentLoaded', async () => {
  const apiUrlEl = document.getElementById('apiUrl');
  const tokenEl = document.getElementById('token');
  const titleEl = document.getElementById('title');
  const companyEl = document.getElementById('company');
  const urlEl = document.getElementById('url');
  const statusEl = document.getElementById('status');
  const saveBtn = document.getElementById('saveBtn');

  const stored = await chrome.storage.local.get(['jh_api_url', 'jh_token']);
  if (stored.jh_api_url) apiUrlEl.value = stored.jh_api_url;
  if (stored.jh_token) tokenEl.value = stored.jh_token;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    urlEl.value = tab.url || '';
    const rawTitle = (tab.title || '').replace(/\s*[-|].*$/, '').trim();
    titleEl.value = rawTitle || 'Software Engineer';
  }

  saveBtn.addEventListener('click', async () => {
    const apiBase = apiUrlEl.value.trim().replace(/\/+$/, '');
    const token = tokenEl.value.trim();
    if (!token) {
      statusEl.style.color = '#be123c';
      statusEl.textContent = 'Please paste your Job Hunter auth token first.';
      return;
    }

    await chrome.storage.local.set({ jh_api_url: apiBase, jh_token: token });
    statusEl.style.color = '#475569';
    statusEl.textContent = 'Saving...';

    try {
      const res = await fetch(`${apiBase}/tools/quick-save-external`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: titleEl.value.trim(),
          company: companyEl.value.trim() || 'External Company',
          url: urlEl.value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save');
      statusEl.style.color = '#047857';
      statusEl.textContent = data.message || 'Saved to Tracker!';
    } catch (err) {
      statusEl.style.color = '#be123c';
      statusEl.textContent = err.message;
    }
  });
});
