-- =====================================================================
-- Kartouch — liste d'amis + messages + appels vocaux (V105) + reprise sur tous tes appareils (V119) + rapports d'erreur anonymes (V121)
-- À coller UNE fois dans Supabase : SQL Editor → New query → coller tout ce fichier → Run.
-- Le relancer plus tard ne casse rien (il met à jour les fonctions).
--
-- Sécurité : les joueurs n'ont AUCUN accès direct aux tables. Tout passe par les fonctions ci-dessous,
-- qui vérifient qui demande (auth.uid()) : on ne voit que ses amis, et seulement ce qu'ils acceptent de montrer.
-- Messages : seulement entre amis, filtrés (liens, coordonnées, insultes), effacés après 30 jours ; bloquer et
-- signaler possibles (signalements à lire dans Table Editor → reports). Jamais de fichiers de jeux.
-- =====================================================================

create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  pseudo        text not null check (pseudo ~ '^[A-Za-z0-9À-ÖØ-öø-ÿ_.-]{3,20}$'),
  friend_code   text not null unique,
  show_playing  boolean not null default true,
  playing       text,
  playing_system text,
  last_seen     timestamptz,
  created_at    timestamptz not null default now()
);
create unique index if not exists profiles_pseudo_lower on public.profiles (lower(pseudo));
-- V105 : appels vocaux, activés par le joueur lui-même (il déclare avoir 16 ans ou plus).
alter table public.profiles add column if not exists voice_ok boolean not null default false;

create table if not exists public.friendships (
  requester  uuid not null references public.profiles(id) on delete cascade,
  addressee  uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create index if not exists friendships_addressee on public.friendships (addressee);

create table if not exists public.reactions (
  id         bigserial primary key,
  sender     uuid not null references public.profiles(id) on delete cascade,
  receiver   uuid not null references public.profiles(id) on delete cascade,
  emoji      text not null check (emoji in ('👍', '🔥', '🎮', '😂', '👏', '🏆')),
  seen       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reactions_receiver on public.reactions (receiver, seen);
create index if not exists reactions_sender on public.reactions (sender, created_at);

-- ---------- V104 : messages entre amis, blocages, signalements ----------
create table if not exists public.messages (
  id          bigserial primary key,
  sender      uuid not null references public.profiles(id) on delete cascade,
  receiver    uuid not null references public.profiles(id) on delete cascade,
  kind        text not null default 'text' check (kind in ('text', 'game')),
  body        text check (body is null or char_length(body) between 1 and 500),
  game_name   text check (game_name is null or char_length(game_name) between 1 and 80),
  game_system text check (game_system is null or char_length(game_system) <= 40),
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists messages_receiver on public.messages (receiver, read);
create index if not exists messages_pair on public.messages (least(sender, receiver), greatest(sender, receiver), created_at);
create index if not exists messages_sender on public.messages (sender, created_at);

create table if not exists public.blocks (
  blocker    uuid not null references public.profiles(id) on delete cascade,
  blocked    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- Signalements : à lire dans Supabase (Table Editor → reports). Le texte signalé est copié ici, pour pouvoir
-- juger même si le message a été effacé entre-temps.
create table if not exists public.reports (
  id           bigserial primary key,
  reporter     uuid references public.profiles(id) on delete set null,
  reported     uuid references public.profiles(id) on delete set null,
  reported_pseudo text,
  message_body text,
  reason       text not null,
  status       text not null default 'à traiter',
  created_at   timestamptz not null default now()
);

alter table public.messages enable row level security;
alter table public.blocks   enable row level security;
alter table public.reports  enable row level security;
revoke all on public.messages, public.blocks, public.reports from anon, authenticated;

-- ---------- V105 : appels vocaux ----------
-- La voix passe directement d'un joueur à l'autre (WebRTC) ; le serveur ne fait que les mettre en relation.
create table if not exists public.calls (
  id         uuid primary key default gen_random_uuid(),
  caller     uuid not null references public.profiles(id) on delete cascade,
  callee     uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'ringing' check (status in ('ringing', 'accepted', 'declined', 'ended', 'missed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (caller <> callee)
);
create index if not exists calls_callee on public.calls (callee, status);
create index if not exists calls_caller on public.calls (caller, created_at);

create table if not exists public.call_signals (
  id         bigserial primary key,
  call_id    uuid not null references public.calls(id) on delete cascade,
  sender     uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('offer', 'answer')),
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_call on public.call_signals (call_id, id);

alter table public.calls        enable row level security;
alter table public.call_signals enable row level security;
revoke all on public.calls, public.call_signals from anon, authenticated;

-- Personne n'accède directement aux tables (ni visiteurs, ni joueurs connectés).
alter table public.profiles    enable row level security;
alter table public.friendships enable row level security;
alter table public.reactions   enable row level security;
revoke all on public.profiles, public.friendships, public.reactions from anon, authenticated;

-- ---------- outils ----------
create or replace function public._me() returns uuid language plpgsql stable as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'non connecté' using errcode = '28000'; end if;
  return u;
end $$;

create or replace function public._are_friends(a uuid, b uuid) returns boolean language sql stable as $$
  select exists (select 1 from public.friendships f
                 where f.status = 'accepted' and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a)));
$$;

create or replace function public._new_code() returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; i int;
begin
  loop
    c := '';
    for i in 1..8 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    c := substr(c, 1, 4) || '-' || substr(c, 5, 4);
    exit when not exists (select 1 from public.profiles where friend_code = c);
  end loop;
  return c;
end $$;

-- ---------- mon profil ----------
-- Crée le profil au premier passage (pseudo choisi à l'inscription), puis le renvoie.
create or replace function public.ensure_profile(p_pseudo text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); p public.profiles;
begin
  select * into p from public.profiles where id = me;
  if not found then
    if p_pseudo is null or p_pseudo !~ '^[A-Za-z0-9À-ÖØ-öø-ÿ_.-]{3,20}$' then raise exception 'pseudo invalide' using errcode = '22023'; end if;
    if exists (select 1 from public.profiles where lower(pseudo) = lower(p_pseudo)) then raise exception 'pseudo déjà pris' using errcode = '23505'; end if;
    insert into public.profiles (id, pseudo, friend_code, last_seen) values (me, p_pseudo, public._new_code(), now()) returning * into p;
  end if;
  return json_build_object('pseudo', p.pseudo, 'friend_code', p.friend_code, 'show_playing', p.show_playing, 'voice_ok', p.voice_ok);
end $$;

-- Présence : appelée toutes les minutes par Kartouch ouvert (jeu en cours facultatif).
create or replace function public.heartbeat(p_playing text default null, p_system text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set last_seen = now(),
         playing = nullif(left(trim(coalesce(p_playing, '')), 80), ''),
         playing_system = nullif(left(trim(coalesce(p_system, '')), 40), '')
   where id = public._me();
end $$;

create or replace function public.set_show_playing(p_show boolean)
returns void language plpgsql security definer set search_path = public as $$
begin update public.profiles set show_playing = coalesce(p_show, true) where id = public._me(); end $$;

-- ---------- demandes d'ami ----------
-- Renvoie : 'sent', 'accepted' (il m'avait déjà demandé), 'already', 'self', 'not_found', 'limit'.
create or replace function public.send_friend_request(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); other uuid;
begin
  select id into other from public.profiles where friend_code = upper(replace(trim(coalesce(p_code, '')), ' ', ''));
  if other is null then return 'not_found'; end if;
  if other = me then return 'self'; end if;
  -- V104 : un joueur bloqué (dans un sens ou dans l'autre) ne peut plus envoyer de demande (sans le lui dire).
  if exists (select 1 from public.blocks where (blocker = me and blocked = other) or (blocker = other and blocked = me)) then return 'not_found'; end if;
  if exists (select 1 from public.friendships where requester = me and addressee = other)
     or public._are_friends(me, other) then return 'already'; end if;
  if exists (select 1 from public.friendships where requester = other and addressee = me and status = 'pending') then
    update public.friendships set status = 'accepted' where requester = other and addressee = me;
    return 'accepted';
  end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 30
     or (select count(*) from public.friendships where (requester = me or addressee = me) and status = 'accepted') >= 300 then
    return 'limit';
  end if;
  insert into public.friendships (requester, addressee) values (me, other);
  return 'sent';
end $$;

create or replace function public.respond_friend_request(p_requester uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  if p_accept then
    update public.friendships set status = 'accepted' where requester = p_requester and addressee = me and status = 'pending';
  else
    delete from public.friendships where requester = p_requester and addressee = me and status = 'pending';
  end if;
end $$;

-- Retire un ami, ou annule une demande envoyée.
create or replace function public.remove_friend(p_other uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  delete from public.friendships where (requester = me and addressee = p_other) or (requester = p_other and addressee = me);
end $$;

-- ---------- listes ----------
-- En ligne = Kartouch ouvert il y a moins de 2 minutes. Le jeu n'est montré que si l'ami l'accepte.
drop function if exists public.my_friends();
create or replace function public.my_friends()
returns table (id uuid, pseudo text, online boolean, last_seen timestamptz, playing text, playing_system text, voice boolean)
language sql security definer set search_path = public stable as $$
  select p.id, p.pseudo,
         coalesce(p.last_seen > now() - interval '2 minutes', false) as online,
         p.last_seen,
         case when p.show_playing and p.last_seen > now() - interval '2 minutes' then p.playing end,
         case when p.show_playing and p.last_seen > now() - interval '2 minutes' then p.playing_system end,
         p.voice_ok
    from public.friendships f
    join public.profiles p on p.id = case when f.requester = public._me() then f.addressee else f.requester end
   where f.status = 'accepted' and public._me() in (f.requester, f.addressee)
   order by 3 desc, lower(p.pseudo);
$$;

create or replace function public.my_requests()
returns table (id uuid, pseudo text, direction text, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select p.id, p.pseudo, 'received', f.created_at from public.friendships f join public.profiles p on p.id = f.requester
   where f.addressee = public._me() and f.status = 'pending'
  union all
  select p.id, p.pseudo, 'sent', f.created_at from public.friendships f join public.profiles p on p.id = f.addressee
   where f.requester = public._me() and f.status = 'pending'
  order by 4 desc;
$$;

-- ---------- réactions ----------
-- Seulement entre amis, emoji d'une liste fixe, 10 par minute au plus.
create or replace function public.send_reaction(p_to uuid, p_emoji text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  if not public._are_friends(me, p_to) then return 'not_friend'; end if;
  if p_emoji not in ('👍', '🔥', '🎮', '😂', '👏', '🏆') then return 'bad_emoji'; end if;
  if (select count(*) from public.reactions where sender = me and created_at > now() - interval '1 minute') >= 10 then return 'slow_down'; end if;
  delete from public.reactions where created_at < now() - interval '7 days';
  insert into public.reactions (sender, receiver, emoji) values (me, p_to, p_emoji);
  return 'sent';
end $$;

-- Réactions reçues pas encore vues (marquées vues en les lisant).
create or replace function public.my_reactions()
returns table (id bigint, from_pseudo text, emoji text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  return query
    with r as (update public.reactions set seen = true where receiver = me and not seen returning reactions.id, reactions.sender, reactions.emoji, reactions.created_at)
    select r.id, p.pseudo, r.emoji, r.created_at from r join public.profiles p on p.id = r.sender order by r.created_at;
end $$;

-- ---------- V104 : messages ----------
-- Texte refusé s'il contient un lien, une adresse e-mail, un numéro de téléphone (protection des plus jeunes)
-- ou une insulte de la liste. Renvoie null si le texte est accepté, sinon la raison.
create or replace function public._message_problem(t text) returns text language plpgsql immutable as $$
declare n text := lower(translate(coalesce(t, ''), 'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ', 'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOooooouUUUuuuuYyy'));
begin
  if n ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then return 'no_contact'; end if;
  if n ~ '(https?://|www\.|discord\.gg|t\.me/|\m[a-z0-9-]{2,}\.(com|fr|net|org|io|gg|xyz|ru|me|ly|link|app|be|co|tv|info|site|shop)\M)' then return 'no_links'; end if;
  if regexp_replace(n, '[^0-9+]', '', 'g') ~ '(\+?33|0)[1-9][0-9]{8}' then return 'no_contact'; end if;
  if n ~ '\m(connard|connasse|salope|pute|putain de ta|encule|enculer|fdp|ntm|nique ta|niquer ta|batard|pd|pede|tapette|negro|negre|bougnoule|youpin|fuck you|motherfucker|bitch|cunt|nigger|nigga|faggot|suicide toi|tue toi|kys)\M' then return 'filtered'; end if;
  return null;
end $$;

create or replace function public._can_talk(a uuid, b uuid) returns text language sql stable as $$
  select case
    when exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) then 'blocked'
    when not public._are_friends(a, b) then 'not_friend'
    else null end;
$$;

create or replace function public._rate_ok(me uuid) returns boolean language sql stable as $$
  select (select count(*) from public.messages where sender = me and created_at > now() - interval '1 minute') < 15
     and (select count(*) from public.messages where sender = me and created_at > now() - interval '1 day') < 500;
$$;

-- Renvoie : 'sent', 'not_friend', 'blocked', 'empty', 'too_long', 'no_links', 'no_contact', 'filtered', 'slow_down'.
create or replace function public.send_message(p_to uuid, p_body text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); b text := btrim(coalesce(p_body, '')); why text;
begin
  why := public._can_talk(me, p_to); if why is not null then return why; end if;
  if b = '' then return 'empty'; end if;
  if char_length(b) > 500 then return 'too_long'; end if;
  why := public._message_problem(b); if why is not null then return why; end if;
  if not public._rate_ok(me) then return 'slow_down'; end if;
  delete from public.messages where created_at < now() - interval '30 days';
  insert into public.messages (sender, receiver, kind, body) values (me, p_to, 'text', b);
  return 'sent';
end $$;

-- « Je te recommande ce jeu » : seulement le nom et la console, jamais de fichier.
create or replace function public.send_game(p_to uuid, p_name text, p_system text default null)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); n text := left(btrim(coalesce(p_name, '')), 80); s text := nullif(left(btrim(coalesce(p_system, '')), 40), ''); why text;
begin
  why := public._can_talk(me, p_to); if why is not null then return why; end if;
  if n = '' then return 'empty'; end if;
  why := public._message_problem(n || ' ' || coalesce(s, '')); if why is not null then return why; end if;
  if not public._rate_ok(me) then return 'slow_down'; end if;
  insert into public.messages (sender, receiver, kind, game_name, game_system) values (me, p_to, 'game', n, s);
  return 'sent';
end $$;

-- Fil de discussion avec un ami (les plus récents), marque comme lus les messages reçus.
create or replace function public.my_conversation(p_with uuid, p_limit int default 60)
returns table (id bigint, mine boolean, kind text, body text, game_name text, game_system text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  update public.messages m set read = true where m.receiver = me and m.sender = p_with and not m.read;
  return query
    select x.id, x.mine, x.kind, x.body, x.game_name, x.game_system, x.created_at from (
      select m.id, m.sender = me as mine, m.kind, m.body, m.game_name, m.game_system, m.created_at
        from public.messages m
       where (m.sender = me and m.receiver = p_with) or (m.sender = p_with and m.receiver = me)
       order by m.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 200)
    ) x order by x.created_at;
end $$;

create or replace function public.my_unread()
returns table (from_id uuid, from_pseudo text, unread bigint)
language sql security definer set search_path = public stable as $$
  select m.sender, p.pseudo, count(*) from public.messages m join public.profiles p on p.id = m.sender
   where m.receiver = public._me() and not m.read
     and not exists (select 1 from public.blocks b where b.blocker = public._me() and b.blocked = m.sender)
   group by m.sender, p.pseudo;
$$;

-- ---------- V104 : bloquer / signaler ----------
-- Bloquer retire aussi l'amitié et les demandes en cours.
create or replace function public.block_user(p_other uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  if p_other = me then return; end if;
  insert into public.blocks (blocker, blocked) values (me, p_other) on conflict do nothing;
  delete from public.friendships where (requester = me and addressee = p_other) or (requester = p_other and addressee = me);
  update public.calls set status = 'ended', updated_at = now()
   where status in ('ringing', 'accepted') and ((caller = me and callee = p_other) or (caller = p_other and callee = me));
end $$;

create or replace function public.unblock_user(p_other uuid)
returns void language plpgsql security definer set search_path = public as $$
begin delete from public.blocks where blocker = public._me() and blocked = p_other; end $$;

create or replace function public.my_blocks()
returns table (id uuid, pseudo text, created_at timestamptz)
language sql security definer set search_path = public stable as $$
  select p.id, p.pseudo, b.created_at from public.blocks b join public.profiles p on p.id = b.blocked
   where b.blocker = public._me() order by b.created_at desc;
$$;

-- Signaler un message reçu (copie du texte gardée pour le modérateur). Renvoie 'reported' ou 'not_found'.
create or replace function public.report_message(p_message bigint, p_reason text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); m public.messages;
begin
  select * into m from public.messages where id = p_message and receiver = me;
  if not found then return 'not_found'; end if;
  if (select count(*) from public.reports where reporter = me and created_at > now() - interval '1 hour') >= 20 then return 'slow_down'; end if;
  insert into public.reports (reporter, reported, reported_pseudo, message_body, reason)
  values (me, m.sender, (select pseudo from public.profiles where id = m.sender),
          coalesce(m.body, '🎮 ' || m.game_name), left(btrim(coalesce(p_reason, 'autre')), 200));
  return 'reported';
end $$;

-- ---------- V105 : appels vocaux ----------
create or replace function public.set_voice(p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin update public.profiles set voice_ok = coalesce(p_on, false) where id = public._me(); end $$;

-- Un appel qui sonne depuis plus de 45 s est « manqué » ; un appel accepté sans signe de vie depuis 6 h est terminé.
create or replace function public._expire_calls() returns void language sql as $$
  update public.calls set status = 'missed', updated_at = now() where status = 'ringing' and created_at < now() - interval '45 seconds';
  update public.calls set status = 'ended', updated_at = now() where status = 'accepted' and updated_at < now() - interval '6 hours';
  delete from public.calls where created_at < now() - interval '2 days';
$$;

-- Renvoie {status, call_id}. status : 'ringing', 'not_friend', 'blocked', 'voice_off' (moi), 'friend_voice_off', 'busy', 'slow_down'.
create or replace function public.start_call(p_to uuid)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); why text; cid uuid;
begin
  perform public._expire_calls();
  why := public._can_talk(me, p_to); if why is not null then return json_build_object('status', why); end if;
  if not (select voice_ok from public.profiles where id = me) then return json_build_object('status', 'voice_off'); end if;
  if not (select voice_ok from public.profiles where id = p_to) then return json_build_object('status', 'friend_voice_off'); end if;
  if exists (select 1 from public.calls where status in ('ringing', 'accepted') and (caller in (me, p_to) or callee in (me, p_to))) then
    return json_build_object('status', 'busy');
  end if;
  if (select count(*) from public.calls where caller = me and created_at > now() - interval '10 minutes') >= 10 then
    return json_build_object('status', 'slow_down');
  end if;
  insert into public.calls (caller, callee) values (me, p_to) returning id into cid;
  return json_build_object('status', 'ringing', 'call_id', cid);
end $$;

create or replace function public.my_incoming_call()
returns table (call_id uuid, from_id uuid, from_pseudo text)
language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  perform public._expire_calls();
  return query select c.id, c.caller, p.pseudo from public.calls c join public.profiles p on p.id = c.caller
   where c.callee = me and c.status = 'ringing' order by c.created_at desc limit 1;
end $$;

-- Seul l'appelé répond ; renvoie le nouvel état (ou 'gone' si l'appel n'existe plus).
create or replace function public.answer_call(p_call uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); st text;
begin
  perform public._expire_calls();
  update public.calls set status = case when p_accept then 'accepted' else 'declined' end, updated_at = now()
   where id = p_call and callee = me and status = 'ringing' returning status into st;
  return coalesce(st, 'gone');
end $$;

create or replace function public.end_call(p_call uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  update public.calls set status = 'ended', updated_at = now()
   where id = p_call and me in (caller, callee) and status in ('ringing', 'accepted');
end $$;

-- État de l'appel pour l'un des deux participants (et « signe de vie » pendant l'appel).
create or replace function public.call_state(p_call uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); st text;
begin
  perform public._expire_calls();
  update public.calls set updated_at = now() where id = p_call and me in (caller, callee) and status = 'accepted';
  select status into st from public.calls where id = p_call and me in (caller, callee);
  return coalesce(st, 'gone');
end $$;

-- Échange des informations de connexion (offre / réponse WebRTC), seulement entre les deux participants.
create or replace function public.send_signal(p_call uuid, p_kind text, p_payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  if not exists (select 1 from public.calls where id = p_call and me in (caller, callee) and status in ('ringing', 'accepted')) then return 'gone'; end if;
  if p_kind not in ('offer', 'answer') then return 'bad_kind'; end if;
  if octet_length(p_payload::text) > 20000 then return 'too_big'; end if;
  if (select count(*) from public.call_signals where call_id = p_call and sender = me) >= 10 then return 'slow_down'; end if;
  insert into public.call_signals (call_id, sender, kind, payload) values (p_call, me, p_kind, p_payload);
  return 'sent';
end $$;

create or replace function public.get_signals(p_call uuid, p_after bigint default 0)
returns table (id bigint, kind text, payload jsonb)
language sql security definer set search_path = public stable as $$
  select s.id, s.kind, s.payload from public.call_signals s join public.calls c on c.id = s.call_id
   where s.call_id = p_call and public._me() in (c.caller, c.callee) and s.sender <> public._me() and s.id > coalesce(p_after, 0)
   order by s.id;
$$;

-- ---------- suppression du compte (RGPD) ----------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin delete from auth.users where id = public._me(); end $$;

-- ---------- V119 : « Commence sur ton PC, continue sur ton téléphone » ----------
-- Un point de reprise par jeu et par joueur (le dernier écrase le précédent). Jamais le jeu lui-même :
-- seulement l'état de la partie (state) et la sauvegarde du jeu (sram), compressés, quelques centaines de Ko.
-- game_key = empreinte du fichier de jeu calculée sur l'appareil (le même jeu donne la même clé partout).
create table if not exists public.resume_points (
  user_id     uuid not null references auth.users(id) on delete cascade,
  game_key    text not null check (game_key ~ '^k[0-9a-f]{24}$'),
  title       text not null check (char_length(title) between 1 and 120),
  system      text check (system is null or char_length(system) <= 40),
  core        text check (core is null or core ~ '^[a-z0-9_.-]{1,40}$'),
  device      text not null check (device in ('pc', 'android', 'web')),
  device_name text check (device_name is null or char_length(device_name) <= 40),
  state       text check (state is null or char_length(state) <= 6000000),
  sram        text check (sram is null or char_length(sram) <= 1500000),
  played_at   timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, game_key)
);
alter table public.resume_points enable row level security;
revoke all on public.resume_points from anon, authenticated;

-- Envoi (ou remplacement) du point de reprise d'un jeu. 300 jeux maximum par joueur (les plus anciens partent).
create or replace function public.put_resume_point(p_game_key text, p_title text, p_system text, p_core text, p_device text,
  p_device_name text, p_state text, p_sram text, p_played_at timestamptz default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); at timestamptz := least(coalesce(p_played_at, now()), now());
begin
  if me is null then raise exception 'non connecté'; end if;
  if p_state is null and p_sram is null then raise exception 'point de reprise vide'; end if;
  insert into public.resume_points as r (user_id, game_key, title, system, core, device, device_name, state, sram, played_at, updated_at)
  values (me, lower(trim(p_game_key)), left(trim(p_title), 120), nullif(left(trim(coalesce(p_system, '')), 40), ''), nullif(lower(trim(coalesce(p_core, ''))), ''),
          p_device, nullif(left(trim(coalesce(p_device_name, '')), 40), ''), p_state, p_sram, at, now())
  on conflict (user_id, game_key) do update
     set title = excluded.title, system = excluded.system, core = excluded.core, device = excluded.device, device_name = excluded.device_name,
         state = excluded.state, sram = coalesce(excluded.sram, r.sram), played_at = excluded.played_at, updated_at = now()
   where r.played_at <= excluded.played_at;   -- une partie plus ancienne n'écrase jamais une plus récente
  delete from public.resume_points where user_id = me and game_key in (
    select game_key from public.resume_points where user_id = me order by played_at desc offset 300);
  return (select played_at from public.resume_points where user_id = me and game_key = lower(trim(p_game_key)));
end $$;

-- Liste (sans les données) : pour afficher « Continuer — joué sur ton PC il y a 5 min ».
create or replace function public.my_resume_points()
returns table (game_key text, title text, system text, core text, device text, device_name text, played_at timestamptz, has_state boolean, has_sram boolean)
language sql security definer set search_path = public stable as $$
  select game_key, title, system, core, device, device_name, played_at, state is not null, sram is not null
    from public.resume_points where user_id = public._me() order by played_at desc limit 50;
$$;

create or replace function public.get_resume_point(p_game_key text)
returns table (game_key text, title text, system text, core text, device text, device_name text, played_at timestamptz, state text, sram text)
language sql security definer set search_path = public stable as $$
  select game_key, title, system, core, device, device_name, played_at, state, sram
    from public.resume_points where user_id = public._me() and game_key = lower(trim(p_game_key));
$$;

create or replace function public.delete_resume_point(p_game_key text)
returns void language sql security definer set search_path = public as $$
  delete from public.resume_points where user_id = public._me() and game_key = lower(trim(p_game_key));
$$;

-- ---------- V121 : rapports d'erreur anonymes (seulement si le joueur l'a accepté) ----------
-- Aucun compte, aucun nom, aucun nom de jeu : version, appareil, console, message d'erreur nettoyé.
-- Lecture : uniquement depuis le tableau de bord Supabase (table fermée aux joueurs).
create table if not exists public.error_reports (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  session    text not null check (session ~ '^[a-z0-9]{8,32}$'),
  version    text check (version is null or char_length(version) <= 20),
  platform   text check (platform in ('pc', 'android', 'web')),
  area       text check (area is null or char_length(area) <= 40),
  message    text not null check (char_length(message) between 1 and 500),
  stack      text check (stack is null or char_length(stack) <= 1500),
  console    text check (console is null or char_length(console) <= 40),
  core       text check (core is null or char_length(core) <= 40),
  last_action text check (last_action is null or char_length(last_action) <= 60),
  ui         text check (ui is null or char_length(ui) <= 40)
);
create index if not exists error_reports_at on public.error_reports (at desc);
create index if not exists error_reports_session on public.error_reports (session, at desc);
alter table public.error_reports enable row level security;
revoke all on public.error_reports from anon, authenticated;

create or replace function public.report_error(p_session text, p_version text, p_platform text, p_area text, p_message text,
  p_stack text, p_console text, p_core text, p_last_action text, p_ui text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  -- 20 rapports par session et par heure, 5 000 par jour en tout : personne ne peut remplir la base.
  if (select count(*) from public.error_reports where session = p_session and at > now() - interval '1 hour') >= 20 then return false; end if;
  if (select count(*) from public.error_reports where at > now() - interval '1 day') >= 5000 then return false; end if;
  insert into public.error_reports (session, version, platform, area, message, stack, console, core, last_action, ui)
  values (p_session, left(p_version, 20), p_platform, left(p_area, 40), left(p_message, 500), left(p_stack, 1500), left(p_console, 40), left(p_core, 40), left(p_last_action, 60), left(p_ui, 40));
  -- Ménage : rien n'est gardé plus de 90 jours.
  if random() < 0.02 then delete from public.error_reports where at < now() - interval '90 days'; end if;
  return true;
end $$;

-- ---------- V143 : Wizz (comme sur MSN) ----------
-- Un « Wizz » fait trembler la fenêtre de l'ami avec un petit son. Seulement entre amis non bloqués,
-- au plus un Wizz toutes les 15 secondes vers le même ami, et 30 par heure : impossible d'inonder quelqu'un.
create table if not exists public.wizz (
  id         bigserial primary key,
  sender     uuid not null references public.profiles(id) on delete cascade,
  receiver   uuid not null references public.profiles(id) on delete cascade,
  seen       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists wizz_receiver on public.wizz (receiver, seen);
alter table public.wizz enable row level security;
revoke all on public.wizz from anon, authenticated;

create or replace function public.send_wizz(p_to uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := public._me(); why text;
begin
  why := public._can_talk(me, p_to); if why is not null then return why; end if;
  if exists (select 1 from public.wizz where sender = me and receiver = p_to and created_at > now() - interval '15 seconds') then return 'slow_down'; end if;
  if (select count(*) from public.wizz where sender = me and created_at > now() - interval '1 hour') >= 30 then return 'slow_down'; end if;
  delete from public.wizz where created_at < now() - interval '1 day';
  insert into public.wizz (sender, receiver) values (me, p_to);
  return 'sent';
end $$;

-- Wizz reçus pas encore vus (marqués vus en les lisant). Ceux de plus de 2 minutes sont marqués vus
-- sans être rendus : on ne fait pas trembler l'écran pour un Wizz envoyé pendant qu'on était absent.
create or replace function public.my_wizz()
returns table (id bigint, from_id uuid, from_pseudo text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare me uuid := public._me();
begin
  return query
    with w as (update public.wizz set seen = true where receiver = me and not seen returning wizz.id, wizz.sender, wizz.created_at)
    select w.id, w.sender, p.pseudo, w.created_at from w join public.profiles p on p.id = w.sender
     where w.created_at > now() - interval '2 minutes'
       and not exists (select 1 from public.blocks b where (b.blocker = me and b.blocked = w.sender) or (b.blocker = w.sender and b.blocked = me))
     order by w.created_at;
end $$;

-- ---------- droits ----------
revoke all on function public._me(), public._are_friends(uuid, uuid), public._new_code(), public._message_problem(text), public._can_talk(uuid, uuid), public._rate_ok(uuid), public._expire_calls() from public, anon, authenticated;
revoke all on function public.ensure_profile(text), public.heartbeat(text, text), public.set_show_playing(boolean),
  public.send_friend_request(text), public.respond_friend_request(uuid, boolean), public.remove_friend(uuid),
  public.my_friends(), public.my_requests(), public.send_reaction(uuid, text), public.my_reactions(), public.delete_my_account(),
  public.send_message(uuid, text), public.send_game(uuid, text, text), public.my_conversation(uuid, int), public.my_unread(),
  public.block_user(uuid), public.unblock_user(uuid), public.my_blocks(), public.report_message(bigint, text),
  public.set_voice(boolean), public.start_call(uuid), public.my_incoming_call(), public.answer_call(uuid, boolean), public.end_call(uuid),
  public.call_state(uuid), public.send_signal(uuid, text, jsonb), public.get_signals(uuid, bigint),
  public.put_resume_point(text, text, text, text, text, text, text, text, timestamptz), public.my_resume_points(), public.get_resume_point(text), public.delete_resume_point(text),
  public.send_wizz(uuid), public.my_wizz()
  from public, anon;
grant execute on function public.ensure_profile(text), public.heartbeat(text, text), public.set_show_playing(boolean),
  public.send_friend_request(text), public.respond_friend_request(uuid, boolean), public.remove_friend(uuid),
  public.my_friends(), public.my_requests(), public.send_reaction(uuid, text), public.my_reactions(), public.delete_my_account(),
  public.send_message(uuid, text), public.send_game(uuid, text, text), public.my_conversation(uuid, int), public.my_unread(),
  public.block_user(uuid), public.unblock_user(uuid), public.my_blocks(), public.report_message(bigint, text),
  public.set_voice(boolean), public.start_call(uuid), public.my_incoming_call(), public.answer_call(uuid, boolean), public.end_call(uuid),
  public.call_state(uuid), public.send_signal(uuid, text, jsonb), public.get_signals(uuid, bigint),
  public.put_resume_point(text, text, text, text, text, text, text, text, timestamptz), public.my_resume_points(), public.get_resume_point(text), public.delete_resume_point(text),
  public.send_wizz(uuid), public.my_wizz()
  to authenticated;
revoke all on function public.report_error(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.report_error(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;
