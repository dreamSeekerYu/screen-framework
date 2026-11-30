// HTML 安全工具：对来自 Excel / JSON 的数据做转义与白名单清理，避免 v-html 引入脚本注入

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

// 把文本中的 HTML 特殊字符转义为实体
export function escapeHtml(value) {
  if (value == null) return ''
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch])
}

// 颜色白名单：仅接受十六进制色值与 var(--xxx) 形式的 CSS 变量
export function safeColor(value, fallback = '') {
  const v = String(value == null ? '' : value).trim()
  if (/^#[0-9a-fA-F]{3,8}$/.test(v)) return v
  if (/^var\(--[\w-]+\)$/.test(v)) return v
  return fallback
}

// 数字白名单：仅接受纯数字，用于 font-size 等样式值
export function safeNumber(value, fallback = '') {
  const v = String(value == null ? '' : value).trim()
  return /^\d+(\.\d+)?$/.test(v) ? v : fallback
}

const ALLOWED_TAGS = new Set(['B', 'STRONG', 'EM', 'I', 'U', 'BR', 'SPAN', 'SMALL', 'SUB', 'SUP'])

// 轻量 HTML 白名单清理：保留允许的标签与 class 属性，其余标签降级为纯文本、其余属性全部移除。
// 作为 SummaryBar 等富文本容器的兜底防线，防止拼接数据里混入 <script> / onerror / javascript: 等。
export function sanitizeHtml(html) {
  if (html == null) return ''
  const raw = String(html)
  if (typeof window === 'undefined' || typeof window.DOMParser === 'undefined') return escapeHtml(raw)

  const doc = new DOMParser().parseFromString(raw, 'text/html')
  const walk = (node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) continue
      if (child.nodeType !== 1) {
        child.remove()
        continue
      }
      if (!ALLOWED_TAGS.has(child.tagName)) {
        child.replaceWith(doc.createTextNode(child.textContent || ''))
        continue
      }
      for (const attr of Array.from(child.attributes)) {
        if (attr.name === 'class' && /^[\w\s-]+$/.test(attr.value)) continue
        child.removeAttribute(attr.name)
      }
      walk(child)
    }
  }
  walk(doc.body)
  return doc.body.innerHTML
}
