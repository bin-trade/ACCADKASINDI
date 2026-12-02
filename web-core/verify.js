/* ACCAD Trace — contrôle d'un reçu à partir du QR et de la copie locale */
(function (root) {
  'use strict';
  const A = root.ACCAD;
  /** lookup(id) → reçu local ou null. Retourne { ok, title, reason, receipt, qr }. */
  A.verify = async function (qrText, lookup, remoteLookup) {
    const qr = A.parseQr(qrText);
    if (!qr || !qr.id) return { ok: false, reason: 'Code illisible ou vide.', qr };
    if (qr.foreign && !/^[A-Z0-9][A-Z0-9\-_.]{5,}$/.test(qr.id)) return { ok: false, reason: 'Ce code n’est pas un reçu ACCAD.', qr };
    let rec = await lookup(qr.id);
    let source = 'LOCAL';
    const syncState = A.sync && A.sync.state ? await A.sync.state() : null;
    const qrIsNewer = Boolean(qr.issuedAt && syncState && syncState.lastSuccess && qr.issuedAt > Number(syncState.lastSuccess) + 60000);
    /* Un reçu local est fiable jusqu'à la dernière synchronisation. Un QR plus récent
       doit repasser par le serveur pour éviter de valider une opération inconnue. */
    if (qrIsNewer && !navigator.onLine) {
      return { ok: false, reason: 'Ce reçu est plus récent que la dernière synchronisation. Vérification impossible hors connexion.', qr, receipt: rec, unknown: true, unavailable: true };
    }
    if (( !rec || qrIsNewer) && remoteLookup && navigator.onLine) {
      try { rec = await remoteLookup(qr.id); source = 'SERVEUR'; }
      catch (error) {
        if (error && error.network) return { ok: false, reason: 'Reçu absent du référentiel local. Vérification impossible hors connexion au service central.', qr, unknown: true, unavailable: true };
        return { ok: false, reason: error && error.message ? error.message : 'Reçu absent ou invalide dans le système.', qr, invalid: true };
      }
    }
    if (!rec) return { ok: false, reason: 'Reçu absent du référentiel local. Vérification impossible hors connexion.', qr, unknown: true, unavailable: true };
    if (String(rec.statut || 'CONFIRMED').toUpperCase() !== 'CONFIRMED') return { ok: false, reason: 'Paiement non confirmé pour ce reçu.', qr, receipt: rec, invalid: true, source };
    const mismatches = [];
    if (qr.plaque && A.up(qr.plaque) !== A.up(rec.plaque)) mismatches.push('plaque');
    if (qr.agent && A.up(qr.agent) !== A.up(rec.agentId) && A.up(qr.agent) !== A.up(rec.agentName)) mismatches.push('agent');
    if (qr.date && A.up(qr.date) !== A.up(rec.date)) mismatches.push('date');
    if (mismatches.length) return { ok: false, reason: 'Le code ne correspond pas au reçu enregistré (' + mismatches.join(', ') + ').', qr, receipt: rec, invalid: true, source };
    return { ok: true, reason: 'Reçu reconnu et valide.', qr, receipt: rec, source };
  };
})(window);
