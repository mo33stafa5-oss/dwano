"use client";

import { Component, type ReactNode } from "react";

/** Keeps one broken widget from taking the whole page down: shows a small retry card in its place. */
export default class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[widget]", this.props.label ?? "", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded-[1.5rem] border border-amber-200 bg-amber-50 p-5 text-sm font-bold text-amber-800">
        تعذّر عرض «{this.props.label ?? "هذا الجزء"}».
        <button type="button" onClick={() => this.setState({ failed: false })} className="mr-3 rounded-lg bg-white px-3 py-1 text-xs font-extrabold text-amber-900 shadow-sm">
          إعادة المحاولة
        </button>
      </div>
    );
  }
}
