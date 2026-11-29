'use strict';
// V102 — liste d'amis : le SQL Supabase (supabase/amis.sql) testé sur un vrai PostgreSQL, s'il y en a un.
// Variable KARTOUCH_PG = « -h <socket> -p <port> -U postgres » (sinon : test ignoré).
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');

function psql(args, db, sql, opts = {}) {
  return execFileSync('psql', [...args, '-d', db, '-v', 'ON_ERROR_STOP=1', '-qAtX', ...(opts.file ? ['-f', opts.file] : ['-c', sql])],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

module.exports = async (ok, skip) => {
  const conn = process.env.KARTOUCH_PG;
  if (!conn) return skip ? skip('liste d’amis (SQL Supabase)', 'PostgreSQL de test absent (KARTOUCH_PG)') : undefined;
  const args = conn.split(/\s+/).filter(Boolean);
  const db = 'retrova_amis_' + process.pid;
  psql(args, 'postgres', `create database ${db}`);
  try {
    psql(args, db, null, { file: path.join(__dirname, 'supabase-shim.sql') });
    psql(args, db, null, { file: path.join(ROOT, 'supabase', 'amis.sql') });
    psql(args, db, null, { file: path.join(ROOT, 'supabase', 'amis.sql') }); // relancé : ne casse rien
    const ids = {};
    for (const n of ['aaron', 'kevin', 'lea']) ids[n] = psql(args, db, `insert into auth.users (email) values ('${n}@test.fr') returning id`);
    // Une requête « en tant que » joueur connecté (rôle authenticated + son identifiant, comme Supabase).
    const as = (who, sql) => psql(args, db, `set role authenticated; set request.jwt.claim.sub = '${ids[who]}'; ${sql}`);
    const asErr = (who, sql) => { try { as(who, sql); return ''; } catch (e) { return String(e.stderr || e.message); } };

    const a = JSON.parse(as('aaron', `select ensure_profile('Aaron')`));
    const k = JSON.parse(as('kevin', `select ensure_profile('Kevin_37')`));
    as('lea', `select ensure_profile('Léa')`);
    const again = JSON.parse(as('aaron', `select ensure_profile(null)`));
    ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(a.friend_code) && a.friend_code !== k.friend_code && again.friend_code === a.friend_code && again.pseudo === 'Aaron',
      'amis (SQL) : profil créé avec un code ami unique (XXXX-XXXX), retrouvé ensuite', JSON.stringify([a, k, again]));
    ok(/pseudo déjà pris/.test(asErr('lea', `select ensure_profile('x')`) || '') === false && /pseudo/.test(psqlErr(() => {
      const extra = psql(args, db, `insert into auth.users (email) values ('x@test.fr') returning id`);
      return psql(args, db, `set role authenticated; set request.jwt.claim.sub = '${extra}'; select ensure_profile('aaron')`);
    })), 'amis (SQL) : pseudo déjà pris refusé (majuscules ignorées)');

    ok(as('aaron', `select send_friend_request('nope-nope')`) === 'not_found' && as('aaron', `select send_friend_request('${a.friend_code}')`) === 'self'
      && as('aaron', `select send_friend_request('${k.friend_code.toLowerCase()}')`) === 'sent' && as('aaron', `select send_friend_request('${k.friend_code}')`) === 'already',
      'amis (SQL) : demande par code ami (code inconnu, soi-même, doublon gérés)');
    const req = as('kevin', `select pseudo || ':' || direction from my_requests()`);
    ok(req === 'Aaron:received' && as('aaron', `select count(*) from my_friends()`) === '0', 'amis (SQL) : la demande arrive chez l’autre, pas encore ami', req);
    as('kevin', `select respond_friend_request('${ids.aaron}', true)`);
    as('kevin', `select heartbeat('Pokemon Rouge Feu', 'Game Boy Advance')`);
    const seen = as('aaron', `select pseudo || '|' || online || '|' || coalesce(playing, '-') || '|' || coalesce(playing_system, '-') from my_friends()`);
    ok(seen === 'Kevin_37|true|Pokemon Rouge Feu|Game Boy Advance', 'amis (SQL) : ami accepté → en ligne et jeu en cours visibles', seen);
    as('kevin', `select set_show_playing(false)`);
    ok(as('aaron', `select coalesce(playing, '-') from my_friends()`) === '-', 'amis (SQL) : « cacher à quoi je joue » respecté');
    psql(args, db, `update profiles set last_seen = now() - interval '10 minutes' where id = '${ids.kevin}'`);
    ok(as('aaron', `select online from my_friends()`) === 'f', 'amis (SQL) : hors ligne après 2 minutes sans signe de vie');

    // Demande croisée : Léa demande Aaron, Aaron entre le code de Léa → amis directement.
    const leaCode = psql(args, db, `select friend_code from profiles where id = '${ids.lea}'`);
    as('lea', `select send_friend_request('${a.friend_code}')`);
    ok(as('aaron', `select send_friend_request('${leaCode}')`) === 'accepted' && as('lea', `select count(*) from my_friends()`) === '1', 'amis (SQL) : deux demandes croisées = amis tout de suite');

    ok(as('aaron', `select send_reaction('${ids.kevin}', '🔥')`) === 'sent' && as('aaron', `select send_reaction('${ids.kevin}', 'insulte')`) === 'bad_emoji',
      'amis (SQL) : réactions seulement dans la liste fixe (pas de texte libre)');
    const got = as('kevin', `select from_pseudo || emoji from my_reactions()`);
    ok(got === 'Aaron🔥' && as('kevin', `select count(*) from my_reactions()`) === '0', 'amis (SQL) : réaction reçue une seule fois', got);
    let last = ''; for (let i = 0; i < 11; i++) last = as('aaron', `select send_reaction('${ids.kevin}', '👍')`);
    ok(last === 'slow_down', 'amis (SQL) : 10 réactions par minute au plus (anti-spam)', last);

    // V104 — messages entre amis
    ok(as('aaron', `select send_message('${ids.kevin}', 'Salut, tu joues ce soir ?')`) === 'sent'
      && as('kevin', `select from_pseudo || ':' || unread from my_unread()`) === 'Aaron:1',
      'messages (SQL) : message envoyé à un ami, compté « non lu » chez lui (V104)');
    const conv = as('kevin', `select string_agg(case when mine then 'moi' else 'lui' end || '|' || coalesce(body, ''), ';' order by created_at) from my_conversation('${ids.aaron}')`);
    ok(conv === 'lui|Salut, tu joues ce soir ?' && as('kevin', `select count(*) from my_unread()`) === '0', 'messages (SQL) : fil de discussion, lu une fois ouvert', conv);
    const refus = ['va voir www.site-louche.com', 'mon mail : kev@gmail.com', 'appelle moi 06 12 34 56 78', 'espèce de connard', '   ', 'x'.repeat(501)].map(t => as('aaron', `select send_message('${ids.kevin}', '${t.replace(/'/g, "''")}')`));
    ok(refus.join(',') === 'no_links,no_contact,no_contact,filtered,empty,too_long', 'messages (SQL) : liens, e-mail, téléphone, insultes, vide et trop long refusés', refus.join(','));
    ok(as('aaron', `select send_message('${ids.kevin}', 'Je suis en retard, j''arrive à 21h !')`) === 'sent', 'messages (SQL) : une phrase normale passe (pas de faux positif)');
    ok(as('kevin', `select send_game('${ids.aaron}', 'Pokemon Rouge Feu', 'Game Boy Advance')`) === 'sent'
      && as('aaron', `select kind || '|' || game_name || '|' || game_system from my_conversation('${ids.kevin}') where kind = 'game'`) === 'game|Pokemon Rouge Feu|Game Boy Advance',
      'messages (SQL) : recommandation de jeu (nom + console, jamais de fichier)');
    ok(as('lea', `select send_message('${ids.kevin}', 'coucou')`) === 'not_friend', 'messages (SQL) : impossible d’écrire à quelqu’un qui n’est pas ami');
    let spam = ''; for (let i = 0; i < 16; i++) spam = as('aaron', `select send_message('${ids.kevin}', 'spam ${i}')`);
    ok(spam === 'slow_down', 'messages (SQL) : anti-spam (15 messages par minute au plus)', spam);
    const msgId = psql(args, db, `select id from messages where sender = '${ids.aaron}' order by id limit 1`);
    ok(as('kevin', `select report_message(${msgId}, 'insultes')`) === 'reported' && as('lea', `select report_message(${msgId}, 'x')`) === 'not_found'
      && psql(args, db, `select reported_pseudo || '|' || message_body || '|' || status from reports`) === 'Aaron|Salut, tu joues ce soir ?|à traiter',
      'messages (SQL) : signaler un message reçu (copie gardée pour la modération), pas celui des autres');
    as('kevin', `select block_user('${ids.aaron}')`);
    const blk = [as('aaron', `select send_message('${ids.kevin}', 'hé')`), as('aaron', `select count(*) from my_friends() where pseudo = 'Kevin_37'`), as('aaron', `select send_friend_request('${k.friend_code}')`), as('kevin', `select pseudo from my_blocks()`)].join(',');
    ok(blk === 'blocked,0,not_found,Aaron', 'messages (SQL) : bloquer = plus d’amitié, plus de messages, plus de demandes', blk);
    as('kevin', `select unblock_user('${ids.aaron}')`);
    as('aaron', `select send_friend_request('${k.friend_code}')`); as('kevin', `select respond_friend_request('${ids.aaron}', true)`);
    ok(/permission denied/.test(asErr('aaron', `select count(*) from messages`)) && /permission denied/.test(asErr('aaron', `select count(*) from reports`)),
      'messages (SQL) : aucun accès direct aux messages ni aux signalements');

    // V105 — appels vocaux
    const sc = (who, to) => JSON.parse(as(who, `select start_call('${ids[to]}')`));
    ok(sc('aaron', 'kevin').status === 'voice_off', 'appels (SQL) : refusé tant que je n’ai pas activé les appels (16 ans et plus) (V105)');
    as('aaron', `select set_voice(true)`);
    ok(sc('aaron', 'kevin').status === 'friend_voice_off', 'appels (SQL) : refusé si l’ami n’a pas activé les appels');
    as('kevin', `select set_voice(true)`);
    const call = sc('aaron', 'kevin');
    const inc = as('kevin', `select from_pseudo || '|' || call_id from my_incoming_call()`);
    ok(call.status === 'ringing' && inc === `Aaron|${call.call_id}` && sc('kevin', 'aaron').status === 'busy', 'appels (SQL) : ça sonne chez l’ami, un 2e appel en même temps est refusé', inc);
    ok(as('aaron', `select send_signal('${call.call_id}', 'offer', '{"type":"offer","sdp":"v=0"}')`) === 'sent'
      && as('kevin', `select kind || '|' || (payload->>'type') from get_signals('${call.call_id}', 0)`) === 'offer|offer'
      && as('aaron', `select count(*) from get_signals('${call.call_id}', 0)`) === '0'
      && as('lea', `select count(*) from get_signals('${call.call_id}', 0)`) === '0'
      && as('lea', `select send_signal('${call.call_id}', 'offer', '{}')`) === 'gone',
      'appels (SQL) : infos de connexion échangées seulement entre les deux participants');
    ok(as('lea', `select answer_call('${call.call_id}', true)`) === 'gone' && as('kevin', `select answer_call('${call.call_id}', true)`) === 'accepted'
      && as('aaron', `select call_state('${call.call_id}')`) === 'accepted', 'appels (SQL) : seul l’appelé peut décrocher');
    as('kevin', `select end_call('${call.call_id}')`);
    ok(as('aaron', `select call_state('${call.call_id}')`) === 'ended', 'appels (SQL) : raccrocher termine l’appel des deux côtés');
    const c2 = sc('kevin', 'aaron'); as('aaron', `select answer_call('${c2.call_id}', false)`);
    psql(args, db, `update calls set created_at = now() - interval '1 minute' where status = 'ringing'`);
    const c3 = sc('aaron', 'kevin'); psql(args, db, `update calls set created_at = now() - interval '1 minute' where id = '${c3.call_id}'`);
    ok(as('kevin', `select call_state('${c2.call_id}')`) === 'declined' && as('aaron', `select call_state('${c3.call_id}')`) === 'missed' && as('kevin', `select count(*) from my_incoming_call()`) === '0',
      'appels (SQL) : appel refusé, appel sans réponse au bout de 45 s = manqué');
    ok(as('lea', `select start_call('${ids.kevin}')`).includes('not_friend'), 'appels (SQL) : impossible d’appeler quelqu’un qui n’est pas ami');
    const c4 = sc('aaron', 'kevin'); as('kevin', `select answer_call('${c4.call_id}', true)`); as('kevin', `select block_user('${ids.aaron}')`);
    ok(as('aaron', `select call_state('${c4.call_id}')`) === 'ended' && sc('aaron', 'kevin').status === 'blocked', 'appels (SQL) : bloquer coupe l’appel et empêche de rappeler');
    as('kevin', `select unblock_user('${ids.aaron}')`); as('aaron', `select send_friend_request('${k.friend_code}')`); as('kevin', `select respond_friend_request('${ids.aaron}', true)`);
    ok(as('aaron', `select voice from my_friends() where pseudo = 'Kevin_37'`) === 't' && /permission denied/.test(asErr('aaron', `select count(*) from calls`)) && /permission denied/.test(asErr('aaron', `select count(*) from call_signals`)),
      'appels (SQL) : la liste d’amis dit qui accepte les appels ; aucun accès direct aux appels');

    // Confidentialité : pas d'accès direct aux tables, pas de réaction à un inconnu, rien sans être connecté.
    const direct = asErr('aaron', `select count(*) from profiles`);
    const anon = (() => { try { psql(args, db, `set role anon; select my_friends()`); return ''; } catch (e) { return String(e.stderr || e.message); } })();
    psql(args, db, `delete from friendships where '${ids.lea}' in (requester, addressee)`);
    ok(/permission denied/.test(direct) && /permission denied/.test(anon) && as('lea', `select send_reaction('${ids.kevin}', '👍')`) === 'not_friend',
      'amis (SQL) : aucun accès direct aux tables, rien pour un visiteur non connecté, pas de réaction à un inconnu', direct + anon);

    { // V119 — reprise sur tous les appareils
      const K = 'k' + 'a1'.repeat(12), now = Date.now();
      const put = (who, dev, state, at) => as(who, `select put_resume_point('${K}', 'Pokémon Rouge Feu', 'GAME BOY ADVANCE', 'mgba', '${dev}', 'Mon PC', ${state ? `'${state}'` : 'null'}, 'U1JBTQ==', '${new Date(at).toISOString()}')`);
      put('aaron', 'pc', 'U1RBVEUx', now - 60000);
      const list = as('aaron', `select title || '|' || device || '|' || has_state || '|' || has_sram from my_resume_points()`);
      put('aaron', 'android', 'U1RBVEUy', now - 120000);   // plus ancien : n'écrase pas
      const kept = as('aaron', `select device || ':' || state from get_resume_point('${K.toUpperCase()}')`);
      put('aaron', 'android', 'U1RBVEUz', now);
      const newer = as('aaron', `select device || ':' || state || ':' || sram from get_resume_point('${K}')`);
      ok(list === 'Pokémon Rouge Feu|pc|true|true' && kept === 'pc:U1RBVEUx' && newer === 'android:U1RBVEUz:U1JBTQ==',
        'reprise (SQL) : point de reprise envoyé, relu, une partie plus ancienne n’écrase jamais la plus récente (V119)', [list, kept, newer].join(' / '));
      ok(as('kevin', `select count(*) from my_resume_points()`) === '0' && as('kevin', `select count(*) from get_resume_point('${K}')`) === '0'
        && /permission denied/.test(psqlErr(() => as('kevin', `select count(*) from resume_points`))) && /point de reprise vide/.test(asErr('aaron', `select put_resume_point('${K}', 'x', null, null, 'pc', null, null, null)`))
        && /violates check/.test(asErr('aaron', `select put_resume_point('../etc', 'x', null, null, 'pc', null, 'QQ==', null)`)),
        'reprise (SQL) : chacun ne voit que ses parties, table fermée, données vides ou clé bizarre refusées (V119)');
    }
    { // V121 — rapports d'erreur anonymes
      const rep = (sess, msg) => psql(args, db, `set role anon; select report_error('${sess}', '121', 'pc', 'erreur', '${msg}', 'launch.js:12', 'GAME BOY ADVANCE', 'mgba', 'shContinue', 'simple fr')`);
      const first = rep('abcdef1234', 'Boom');
      for (let i = 0; i < 25; i++) rep('abcdef1234', 'Boom ' + i);
      const n = psql(args, db, `select count(*) from error_reports where session = 'abcdef1234'`);
      ok(first === 't' && n === '20', 'rapports d’erreur (SQL) : envoi sans compte, 20 par heure maximum par session (V121)', first + ' / ' + n);
      ok(/permission denied/.test(psqlErr(() => psql(args, db, `set role anon; select count(*) from error_reports`))) && /permission denied/.test(psqlErr(() => as('kevin', `select count(*) from error_reports`)))
        && /violates check/.test(psqlErr(() => rep('../x', 'Boom'))), 'rapports d’erreur (SQL) : personne ne peut les lire depuis l’appli, session bizarre refusée (V121)');
    }
    as('kevin', `select remove_friend('${ids.aaron}')`);
    ok(as('aaron', `select count(*) from my_friends()`) === '0', 'amis (SQL) : retirer un ami');
    as('aaron', `select delete_my_account()`);
    ok(psql(args, db, `select count(*) from profiles where id = '${ids.aaron}'`) === '0' && psql(args, db, `select count(*) from auth.users where id = '${ids.aaron}'`) === '0'
      && psql(args, db, `select count(*) from reactions where sender = '${ids.aaron}'`) === '0' && psql(args, db, `select count(*) from resume_points where user_id = '${ids.aaron}'`) === '0', 'amis (SQL) : supprimer son compte efface tout (RGPD), points de reprise compris');
  } finally {
    try { psql(args, 'postgres', `drop database if exists ${db} with (force)`); } catch (e) {}
  }
};
function psqlErr(fn) { try { fn(); return ''; } catch (e) { return String(e.stderr || e.message); } }
if (require.main === module) {
  let f = 0; const ok = (c, l, e = '') => { console.log((c ? '  ✔ ' : '  ✖ ') + l + (c || !e ? '' : '  → ' + e)); if (!c) f++; };
  module.exports(ok, (n, w) => console.log('  - ' + n + ' ignoré : ' + w)).then(() => process.exit(f ? 1 : 0)).catch(e => { console.error(e.stderr || e); process.exit(1); });
}
