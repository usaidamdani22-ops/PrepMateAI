import { Component } from "react";

// If any page throws while rendering, show a friendly screen instead of a blank white page.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="ra-section x-narrow">
        <div className="ra-card x-center" role="alert">
          <h2>Something went wrong</h2>
          <p className="x-muted">
            This page hit an unexpected problem. Your account and saved data are safe.
          </p>
          <p className="x-gap">
            <button className="ra-button" type="button" onClick={() => window.location.reload()}>
              Reload page
            </button>{" "}
            <a className="button button-quiet" href="#/">Go home</a>
          </p>
        </div>
      </section>
    );
  }
}
