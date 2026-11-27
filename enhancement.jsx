import React, {Component, useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './font-local.css';

class EnhancementBoundary extends Component {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Ready({onReady, children}) {
  useLayoutEffect(onReady, [onReady]);
  return children;
}

export function mountEnhanced({root, onReady, onError}, content) {
  createRoot(root).render(
    <EnhancementBoundary onError={onError}>
      <Ready onReady={onReady}>{content}</Ready>
    </EnhancementBoundary>,
  );
}
