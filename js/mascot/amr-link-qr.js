/* The pairing link is encoded entirely in this browser. */
(() => {
    'use strict';
    const current = new WeakMap();

    function clear(canvas) {
        current.delete(canvas);
        canvas.width = canvas.height = 0;
    }

    async function draw(canvas, url) {
        clear(canvas);
        const ticket = {};
        current.set(canvas, ticket);
        const {qrcode} = await import('../vendor/qrcode-generator-2.0.4.mjs');
        if (current.get(canvas) !== ticket) return;

        const qr = qrcode(0, 'M');
        qr.addData(new URL(url, document.baseURI).href, 'Byte');
        qr.make();
        const cell = 6;
        const quietZone = 4 * cell;
        const side = qr.getModuleCount() * cell + 2 * quietZone;
        canvas.width = canvas.height = side;
        const context = canvas.getContext('2d', {alpha:false});
        if (!context) throw new Error('This browser could not display the QR code.');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, side, side);
        context.translate(quietZone, quietZone);
        qr.renderTo2dContext(context, cell);
    }

    window.AmrLinkQR = Object.freeze({draw, clear});
})();
