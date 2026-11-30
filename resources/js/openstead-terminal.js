import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

window.opensteadTerminal = async function connect({ host, status, instance, open, read, input, close }) {
    const terminal = new Terminal({ disableStdin: true, convertEol: false, scrollback: 1500,
        theme: { background: '#00000000', foreground: '#eee9f2' } });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(host);
    fit.fit();
    const dimensions = () => ({
        cols: Math.min(300, Math.max(20, terminal.cols)),
        rows: Math.min(100, Math.max(5, terminal.rows)),
    });
    let id, timer, connected = true, cursor = 0;
    let pending = Promise.resolve();

    function cleanup() {
        connected = false;
        clearTimeout(timer);
        terminal.dispose();
    }

    async function disconnect() {
        if (!connected) return;
        cleanup();
        try {
            if (id) await close(id);
            status.textContent = 'Disconnected.';
        } catch (error) {
            status.textContent = error.message;
        }
    }

    async function poll() {
        if (!connected) return;
        try {
            const state = await read(id, cursor);
            if (!connected) return;
            for (const frame of state.frames) terminal.write(Uint8Array.from(atob(frame.data), char => char.charCodeAt(0)));
            cursor = state.cursor;
            status.textContent = state.detail || state.status;
            terminal.options.disableStdin = state.status !== 'open';
            if (['pending', 'connecting', 'open'].includes(state.status)) timer = setTimeout(poll, state.hasMore ? 100 : 1200);
        } catch (error) {
            status.textContent = error.message;
            terminal.options.disableStdin = true;
        }
    }

    function send(payload) {
        pending = pending.then(async () => {
            if (connected && id) await input(id, { ...payload, requestId: crypto.randomUUID() });
        }).catch(error => { status.textContent = error.message; });
    }

    try {
        ({ id } = await open({ instance, ...dimensions(), requestId: crypto.randomUUID() }));
    } catch (error) {
        cleanup();
        throw error;
    }

    terminal.onData(data => {
        const bytes = new TextEncoder().encode(data);
        for (let offset = 0; offset < bytes.length; offset += 4096) {
            send({ input: btoa(String.fromCharCode(...bytes.slice(offset, offset + 4096))) });
        }
    });
    const observer = new ResizeObserver(() => {
        fit.fit();
        send(dimensions());
    });
    observer.observe(host);
    const disconnectSession = () => {
        observer.disconnect();
        window.removeEventListener('pagehide', disconnectSession);
        return disconnect();
    };
    window.addEventListener('pagehide', disconnectSession, { once: true });
    void poll();
    terminal.focus();
    return disconnectSession;
};
