/* Run before the router, analytics and third-party embeds. A presentation
   invitation is a one-time secret and never belongs in browser storage. */
(() => {
    'use strict';
    let invitation;
    function capture() {
        const prefix = '#companion=';
        if (!location.hash.startsWith(prefix)) return;
        const token = location.hash.slice(prefix.length);
        history.replaceState(history.state, '', location.pathname + location.search);
        invitation = {token:/^[a-zA-Z0-9_-]{43}$/.test(token) ? token : '', until:Date.now()+180000};
        window.dispatchEvent(new Event('amr-bridge-scan'));
    }
    window.takeAmrBridgeInvite = () => {
        const next = invitation;
        invitation = undefined;
        return next;
    };
    capture();
    window.addEventListener('hashchange',capture);
})();
