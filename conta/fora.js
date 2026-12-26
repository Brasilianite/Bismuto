/* A página de fora do ar do site: volta sozinha pro lugar certo quando o Bismuto responder. */
const look = async () => { if (document.hidden) return; try { if ((await fetch('/api/config', { cache: 'no-store' })).ok) location.reload(); } catch { /* sem internet */ } };
setInterval(look, 10000);
document.addEventListener('visibilitychange', look);
document.getElementById('again').onclick = () => location.reload();
