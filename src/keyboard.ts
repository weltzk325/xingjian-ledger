/** iOS 弹出键盘时布局视口不变，只有可视视口变矮。把被遮住的高度交给样式，让弹窗停在键盘上方。 */
export function trackKeyboard() {
  const view = window.visualViewport
  // 手机预览里由外层页面模拟键盘
  if (!view || window.self !== window.top) return
  const update = () => {
    // 双指放大也会缩小可视视口，此时不处理。
    const hidden = view.scale > 1.01 ? 0 : window.innerHeight - view.height - view.offsetTop
    document.documentElement.style.setProperty(
      '--keyboard',
      (hidden > 80 ? Math.round(hidden) : 0) + 'px',
    )
  }
  view.addEventListener('resize', update)
  view.addEventListener('scroll', update)
}
