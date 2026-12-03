import { Component } from 'react';

// Если украшение или окно не смогли нарисоваться, остальное приложение продолжает работать
export class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.warn('ui:', e); }
  render() { return this.state.failed ? this.props.fallback ?? null : this.props.children; }
}
