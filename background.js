// Background service worker (Chrome / Edge / Firefox MV3)
const api = typeof browser !== 'undefined' ? browser : chrome;

async function openOrganizerTab() {
  const url = api.runtime.getURL('app.html');
  const existingTabs = await api.tabs.query({ url });
  if (existingTabs && existingTabs.length > 0) {
    const tab = existingTabs[0];
    await api.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await api.windows.update(tab.windowId, { focused: true });
    }
    return;
  }
  await api.tabs.create({ url });
}

api.action.onClicked.addListener(() => {
  openOrganizerTab();
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'OPEN_ORGANIZER') {
    openOrganizerTab()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
  return false;
});
