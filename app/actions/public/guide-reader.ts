// The guide and its anchor links work without a client runtime.
function enhanceGuide(article: HTMLElement) {
  const progress = article.querySelector<HTMLElement>('.reading-progress')!
  const toc = article.querySelector<HTMLElement>('.article-toc')!
  const links = Array.from(toc.querySelectorAll('a'))
  const nativeProgress =
    CSS.supports('animation-timeline: --article') && CSS.supports('animation-range: contain')
  const nativeLinks =
    CSS.supports('scroll-target-group: auto') && CSS.supports('selector(:target-current)')

  const sections = links.map((link) => document.getElementById(link.hash.slice(1))!)
  function sync() {
    const target = nativeLinks && toc.querySelector<HTMLAnchorElement>('a:target-current')
    const index = sections.findLastIndex((section) => section.getBoundingClientRect().top <= 80)
    let current = target || links[Math.max(0, index)]
    // Several anchors can share the last available scroll position on tall screens.
    const atEnd =
      scrollY + document.documentElement.clientHeight >= document.documentElement.scrollHeight - 1
    const selected = links.findIndex((link) => link.hash === location.hash)
    if (selected >= 0) {
      const section = sections[selected]
      const top = section.getBoundingClientRect().top
      const margin = parseFloat(getComputedStyle(section).scrollMarginTop)
      if ((atEnd && top >= margin - 1) || Math.abs(top - margin) < 2) current = links[selected]
    }
    for (const item of links) {
      if (item === current) item.setAttribute('aria-current', 'location')
      else item.removeAttribute('aria-current')
    }
  }
  if (!nativeLinks) {
    const observer = new IntersectionObserver(sync, { rootMargin: '-80px 0px 0px' })
    for (const section of sections) observer.observe(section)
  }
  // Chromium updates :target-current after scrollend and the first frame.
  const afterLayout = () => requestAnimationFrame(() => requestAnimationFrame(sync))
  document.addEventListener('scrollend', afterLayout)
  window.addEventListener('hashchange', afterLayout)
  window.addEventListener('pageshow', afterLayout)
  window.addEventListener('resize', afterLayout)
  sync()

  // Count from the top of the page to the last line, excluding actions, links and footer.
  let end = 0
  function draw() {
    if (end <= 0) return
    progress.style.transform = 'scaleX(' + Math.max(0, Math.min(1, scrollY / end)) + ')'
  }
  function measure() {
    const bounds = article.getBoundingClientRect()
    end = bounds.bottom + scrollY - document.documentElement.clientHeight
    progress.hidden = end <= 0
    if (nativeProgress) {
      article.style.setProperty('--reading-start', bounds.top + scrollY + 'px')
    } else if (end > 0) draw()
  }
  if (!nativeProgress) document.addEventListener('scroll', draw, { passive: true })
  const size = new ResizeObserver(measure)
  size.observe(article)
  size.observe(document.body)
  window.addEventListener('resize', measure)
  measure()
}

const article = document.querySelector<HTMLElement>('.guide-article')
if (article) enhanceGuide(article)
