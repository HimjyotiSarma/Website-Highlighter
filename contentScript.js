;(() => {
  const HCLASS = 'whs-mark'
  let tooltipEl = null

  // --------- XPath helpers (support element & text nodes) ---------
  function xPathFor(node) {
    if (!node) return ''
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentNode
      const idx = textIndexInParent(node)
      return xPathFor(parent) + `/text()[${idx}]`
    }
    if (node === document.documentElement) return '/html'
    if (node === document.body) return '/html/body'
    if (node.id) return `//*[@id="${cssEscape(node.id)}"]`
    const parts = []
    while (
      node &&
      node.nodeType === Node.ELEMENT_NODE &&
      node !== document.documentElement
    ) {
      let index = 1
      let sibling = node.previousSibling
      while (sibling) {
        if (
          sibling.nodeType === Node.ELEMENT_NODE &&
          sibling.nodeName === node.nodeName
        )
          index++
        sibling = sibling.previousSibling
      }
      parts.unshift(`${node.nodeName.toLowerCase()}[${index}]`)
      node = node.parentNode
      if (node && node.id) {
        parts.unshift(`*[@id="${cssEscape(node.id)}"]`)
        break
      }
    }
    return '/' + parts.join('/')
  }

  function nodeByXPath(xpath) {
    try {
      return document.evaluate(
        xpath,
        document,
        null,
        XPathResult.FIRST_ORDERED_NODE_TYPE,
        null
      ).singleNodeValue
    } catch {
      return null
    }
  }
  function textIndexInParent(textNode) {
    let idx = 0
    const parent = textNode.parentNode
    if (!parent) return 1
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === Node.TEXT_NODE) idx++
      if (n === textNode) return idx
    }
    return 1
  }
  function cssEscape(id) {
    return CSS && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"')
  }

  // --------- Storage helpers ---------
  function getAll(cb) {
    chrome.storage.local.get(['highlights'], (d) => cb(d.highlights || []))
  }
  function setAll(list, cb) {
    chrome.storage.local.set({ highlights: list }, cb)
  }

  // --------- Tooltip UI ---------
  function removeTooltip() {
    if (tooltipEl && tooltipEl.parentNode)
      tooltipEl.parentNode.removeChild(tooltipEl)
    tooltipEl = null
  }
  function showTooltip(x, y, onSave) {
    removeTooltip()
    tooltipEl = document.createElement('div')
    tooltipEl.className = 'whs-tooltip'
    tooltipEl.innerHTML = `Save highlight? <button id="whs-save">Save</button> <button id="whs-cancel">×</button>`
    tooltipEl.style.left = x + 'px'
    tooltipEl.style.top = y + 'px'
    document.body.appendChild(tooltipEl)
    tooltipEl.querySelector('#whs-save').addEventListener('click', () => {
      onSave()
      removeTooltip()
    })
    tooltipEl
      .querySelector('#whs-cancel')
      .addEventListener('click', removeTooltip)
  }

  // --------- Range (serialize/restore) ---------
  function serializeRange(range) {
    return {
      sid: xPathFor(range.startContainer),
      so: range.startOffset,
      eid: xPathFor(range.endContainer),
      eo: range.endOffset,
    }
  }
  function rangeFromSerialized(s) {
    const sn = nodeByXPath(s.sid)
    const en = nodeByXPath(s.eid)
    if (!sn || !en) return null
    try {
      const r = document.createRange()
      r.setStart(sn, s.so)
      r.setEnd(en, s.eo)
      return r
    } catch {
      return null
    }
  }

  // --------- DOM highlight helpers ---------
  function wrapRange(range, id) {
    const mark = document.createElement('mark')
    mark.className = HCLASS
    mark.setAttribute('data-whs-id', id)
    try {
      // safer than surroundContents for complex ranges
      const frag = range.extractContents()
      mark.appendChild(frag)
      range.insertNode(mark)
      return [mark]
    } catch (e) {
      console.warn('wrapRange failed', e)
      return []
    }
  }
  function unhighlightById(id) {
    document
      .querySelectorAll(`mark.${HCLASS}[data-whs-id="${id}"]`)
      .forEach((m) => {
        const p = m.parentNode
        while (m.firstChild) p.insertBefore(m.firstChild, m)
        p.removeChild(m)
      })
  }

  // --------- Save & restore ---------
  function saveCurrentSelection() {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    const text = sel.toString().trim()
    if (!text) return
    const rect = range.getBoundingClientRect()
    const x = rect.left + window.scrollX
    const y = rect.bottom + window.scrollY + 8
    showTooltip(x, y, () => {
      const id = crypto.randomUUID()
      const entry = {
        id,
        url: location.href,
        origin: location.origin,
        title: document.title,
        createdAt: Date.now(),
        text: text.length > 300 ? text.slice(0, 300) + '…' : text,
        serialized: serializeRange(range),
      }
      getAll((all) => {
        // de-dupe by url + exact serialized coordinates
        const dup = all.find(
          (h) =>
            h.url === entry.url &&
            h.serialized &&
            h.serialized.sid === entry.serialized.sid &&
            h.serialized.so === entry.serialized.so &&
            h.serialized.eid === entry.serialized.eid &&
            h.serialized.eo === entry.serialized.eo
        )
        if (dup) return
        wrapRange(range, id)
        all.unshift(entry)
        setAll(all)
      })
    })
  }

  function restoreForThisPage() {
    const url = location.href
    getAll((all) => {
      for (const h of all) {
        if (h.url !== url || !h.serialized) continue
        if (document.querySelector(`mark.${HCLASS}[data-whs-id="${h.id}"]`))
          continue
        const r = rangeFromSerialized(h.serialized)
        if (r) wrapRange(r, h.id)
      }
    })
  }

  // --------- Listeners ---------
  document.addEventListener('mouseup', () =>
    setTimeout(saveCurrentSelection, 0)
  )
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') removeTooltip()
  })
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'UNHIGHLIGHT' && msg.id) unhighlightById(msg.id)
  })
  // initial restore
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', restoreForThisPage)
  } else {
    restoreForThisPage()
  }
})()
