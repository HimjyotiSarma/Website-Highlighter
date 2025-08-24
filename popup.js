function fmt(ts) {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return ''
  }
}
function escapeHtml(str) {
  const d = document.createElement('div')
  d.appendChild(document.createTextNode(str || ''))
  return d.innerHTML
}

function getAll() {
  return new Promise((res) =>
    chrome.storage.local.get(['highlights', 'openaiApiKey'], (d) => res(d))
  )
}
function setApiKey(k) {
  return new Promise((res) =>
    chrome.storage.local.set({ openaiApiKey: k }, res)
  )
}

async function render() {
  const { highlights = (openaiFallback = []), openaiApiKey } = await getAll()
  const list = document.getElementById('list')
  list.innerHTML = ''
  const items = highlights || []
  if (!items.length) {
    list.innerHTML = '<div class="meta">No highlights yet.</div>'
    return
  }
  for (const h of items) {
    const card = document.createElement('div')
    card.className = 'card'
    const hostname = (() => {
      try {
        return new URL(h.url).hostname
      } catch {
        return h.url
      }
    })()
    card.innerHTML = `
      <div class="meta">${escapeHtml(hostname)} • ${fmt(h.createdAt)}</div>
      <div class="text">${escapeHtml(h.text)}</div>
      <div class="row">
        <a href="${
          h.url
        }" target="_blank" rel="noreferrer"><button>Open Page</button></a>
        <button data-id="${h.id}" class="delete">Delete</button>
      </div>`
    list.appendChild(card)
  }
  list.querySelectorAll('.delete').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.getAttribute('data-id')
      await new Promise((res) =>
        chrome.runtime.sendMessage({ type: 'DELETE_HIGHLIGHT', id }, () =>
          res()
        )
      )
      // also notify active tab to unhighlight immediately
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id)
          chrome.tabs.sendMessage(tabs[0].id, { type: 'UNHIGHLIGHT', id })
      })
      render()
    })
  })
  if (openaiApiKey) document.getElementById('apiKey').value = openaiApiKey
}

async function summarize() {
  const { highlights = [], openaiApiKey } = await getAll()
  const key = document.getElementById('apiKey').value || openaiApiKey
  if (!highlights.length) {
    alert('No highlights to summarize.')
    return
  }
  if (!key) {
    const joined = highlights.map((h) => `• ${h.text}`).join('\n')
    alert('Your Highlights (local):\n\n' + joined)
    return
  }
  try {
    const content = highlights
      .slice(0, 40)
      .map((h, i) => `${i + 1}. ${h.text}`)
      .join('\n')
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 300,
        messages: [
          {
            role: 'system',
            content: 'You summarize user highlights concisely.',
          },
          {
            role: 'user',
            content: `Summarize these highlights:\n\n${content}`,
          },
        ],
      }),
    })
    const data = await resp.json()
    if (data.error) {
      alert(data.error.message || 'OpenAI error')
      return
    }
    const summary =
      data.choices?.[0]?.message?.content?.trim() || '(no summary)'
    alert(summary)
    if (document.getElementById('apiKey').value) await setApiKey(key)
  } catch (e) {
    console.error(e)
    alert('Failed to summarize.')
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('refresh').addEventListener('click', render)
  document.getElementById('summarize').addEventListener('click', summarize)
  document
    .getElementById('apiKey')
    .addEventListener('change', (e) => setApiKey(e.target.value))
  render()
})
