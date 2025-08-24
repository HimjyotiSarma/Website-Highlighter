// Handles storage mutations and relays unhighlight events to the active tab
chrome.runtime.onInstalled.addListener(() =>
  console.log('Website Highlight Saver installed')
)

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'DELETE_HIGHLIGHT') {
    const { id } = msg
    chrome.storage.local.get(['highlights'], (data) => {
      const all = data.highlights || []
      const filtered = all.filter((h) => h.id !== id)
      chrome.storage.local.set({ highlights: filtered }, () => {
        // attempt to unhighlight in the sender tab (if available)
        if (sender?.tab?.id) {
          chrome.tabs.sendMessage(sender.tab.id, { type: 'UNHIGHLIGHT', id })
        }
        sendResponse({ ok: true })
      })
    })
    return true // keep the message channel open for async response
  }
})
