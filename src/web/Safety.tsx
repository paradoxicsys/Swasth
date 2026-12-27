import { Component, type ReactNode } from 'react'
import { keepNow } from './pages.ts'

/** If a page breaks, what was in progress in this tab is dropped, so a reload cannot break again. Saved exercises stay. */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch() { keepNow(null); try { history.replaceState(null, '') } catch { /* the reload still helps */ } }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main className="resume">
        <h1>Something went wrong</h1>
        <p>Your saved exercises are safe. <span lang="hi">आपकी सेव की हुई एक्सरसाइज़ सुरक्षित हैं।</span></p>
        <button className="primary" onClick={() => location.reload()}>Open again · <span lang="hi">फिर से खोलें</span></button>
      </main>
    )
  }
}
