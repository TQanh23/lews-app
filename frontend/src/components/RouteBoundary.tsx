import { Component, type ReactNode } from "react"

/** One page that throws shows this box; the layout (banner, status bar, menu) stays. Keyed by the page (first path segment) in Layout. */
export class RouteBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
        Trang này gặp lỗi khi hiển thị ({this.state.error.name}). Chọn trang khác hoặc tải lại trang.
      </div>
    )
  }
}
