/** HTML sintético SOLO para tests del parser; no representa ninguna empresa real. */
export const BASIC_HTML = `<!doctype html><html><head><title>Clínica Test</title><meta name="description" content="desc"></head>
<body><h1>Clínica de prueba</h1><a href="mailto:info@clinicatest.example.es">Email</a><a href="tel:+34911222333">Llamar</a>
<a href="https://www.instagram.com/clinicatest">IG</a><a href="/contacto">Contacto</a><a href="https://wa.me/34600111222">WhatsApp</a>
<button>Pedir cita</button><form action="/enviar"><input name="nombre"><input name="telefono" type="tel"><textarea name="mensaje"></textarea></form>
<script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC123"></script><img src="a.png"><img src="b.png" alt="b"></body></html>`;
export const BARE_HTML = `<html><head><title>x</title></head><body><p>Hola</p><a href="tel:+34911000000">911 000 000</a></body></html>`;
