import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './styles.css';

class Boundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error(err); }
  render() {
    if (this.state.err) {
      return (
        <div className="lock"><div className="state" style={{ maxWidth: 420 }}>
          <b>Something went wrong on this page</b>
          <span>Reload to try again. Your data has not changed.</span>
          <button className="btn" onClick={() => this.setState({ err: null })}>Try again</button>
        </div></div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(<Boundary><App /></Boundary>);
