import { Component, type ErrorInfo, type ReactNode } from 'react';
import { getWebGlDiagnostics } from '../../systems/softwareGl';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class GameErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[MIRZAPUR] Application render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const diag = getWebGlDiagnostics();
      const likelyWebGl = !diag.available || /webgl|context|shader|three/i.test(this.state.message);
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#141312] text-[#f2e8d5] p-6">
          <div className="max-w-lg w-full border border-white/15 bg-[#1e1b18] p-6 rounded space-y-4">
            <div className="text-[11px] font-mono tracking-[0.18em] text-[#d9a441]">
              {likelyWebGl ? 'GRAPHICS INITIALIZATION' : 'APPLICATION RENDER ERROR'}
            </div>
            <h1 className="font-display text-3xl tracking-wide text-[#f2e8d5]">
              {likelyWebGl ? '3D Scene Could Not Start' : 'Mirzapur Encountered an Error'}
            </h1>
            <p className="text-sm text-[#c7bca9] leading-relaxed">
              {this.state.message || 'An unexpected runtime exception stopped rendering.'}
            </p>
            <div className="rounded border border-white/10 bg-[#141210] p-3 text-[11px] font-mono text-[#b9ab94] space-y-1">
              <div>WebGL Probe: {diag.available ? `${diag.version.toUpperCase()} (${diag.renderer})` : 'Unavailable'}</div>
              <div>{diag.reason}</div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 bg-[#c8372d] hover:bg-[#b02d24] text-white text-sm font-semibold tracking-wide rounded cursor-pointer transition-colors"
              >
                Reload Game
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2.5 border border-white/15 bg-[#26211c] hover:bg-[#312a24] text-[#e3d9c5] text-sm font-medium rounded cursor-pointer transition-colors"
              >
                Retry Render
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
