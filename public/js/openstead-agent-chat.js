// ChatCN Conversation, Scroll to bottom, and Prompt input adapted to the
// Openstead DOM. https://chatcn.dev/docs/license
export function mountTranscript(root) {
    const panel = root.querySelector("[data-agent-transcript]");
    const scroll = root.querySelector("[data-agent-scroll]");
    const messages = root.querySelector("[data-agent-result]");
    const latest = root.querySelector("[data-agent-latest]");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let following = true;

    const atBottom = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight <= 48;
    const refresh = () => {
        panel.hidden = !messages.childElementCount;
        if (following && !panel.hidden) scroll.scrollTop = scroll.scrollHeight;
        latest.hidden = panel.hidden || atBottom();
    };

    scroll.addEventListener("scroll", () => {
        following = atBottom();
        latest.hidden = following;
    }, { passive: true });
    latest.addEventListener("click", () => {
        following = true;
        scroll.focus({ preventScroll: true });
        scroll.scrollTo({ top: scroll.scrollHeight, behavior: reducedMotion.matches ? "instant" : "smooth" });
    });

    const observer = new ResizeObserver(refresh);
    observer.observe(messages);
    observer.observe(scroll);

    return {
        append(node) {
            messages.append(node);
            refresh();
        },
        reset() {
            following = true;
            messages.replaceChildren();
            refresh();
        },
        disconnect: () => observer.disconnect(),
    };
}

export function mountPromptKeyboard(input, submit, stop) {
    let composing = false;
    let end;
    const touch = matchMedia("(pointer: coarse)");
    input.addEventListener("compositionstart", () => {
        clearTimeout(end);
        composing = true;
    });
    input.addEventListener("compositionend", () => {
        // Safari can report compositionend before the Enter that confirms it.
        end = setTimeout(() => { composing = false; }, 0);
    });
    input.addEventListener("keydown", event => {
        if (event.defaultPrevented || composing || event.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape" && stop()) {
            event.preventDefault();
            return;
        }
        if (event.key !== "Enter" || event.shiftKey || event.altKey) return;
        if (touch.matches && !event.metaKey && !event.ctrlKey) return;
        event.preventDefault();
        submit();
    });
}
