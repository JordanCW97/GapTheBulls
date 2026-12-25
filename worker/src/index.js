/**
 * Gap The Bulls leaderboard API (Cloudflare Worker + D1).
 *
 *   GET    /api/scores?mode=normal&limit=5   top scores for a mode
 *   POST   /api/scores                       { username, score, mode, note? }
 *   DELETE /api/scores/:id                   moderation, needs `Authorization: Bearer <ADMIN_TOKEN>`
 */

const MODES = new Set(['normal', 'charlotte']);
const MAX_NAME = 12;
const MAX_NOTE = 80;
const MAX_SCORE = 9999;
const MAX_LIMIT = 25;
const COOLDOWN_SECONDS = 10;
const DAILY_LIMIT_PER_IP = 200;

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const cors = corsHeaders(request, env);

        if (request.method === 'OPTIONS') {
            return new Response(null, {status: 204, headers: cors});
        }

        try {
            if (url.pathname === '/api/scores') {
                if (request.method === 'GET') return await listScores(url, env, cors);
                if (request.method === 'POST') return await createScore(request, env, cors);
                return json({error: 'Method not allowed'}, 405, cors);
            }

            const match = url.pathname.match(/^\/api\/scores\/(\d+)$/);
            if (match && request.method === 'DELETE') {
                return await deleteScore(request, env, cors, Number(match[1]));
            }

            if (url.pathname === '/' || url.pathname === '/api') {
                return json({ok: true, service: 'gap-the-bulls-api'}, 200, cors);
            }

            return json({error: 'Not found'}, 404, cors);
        } catch (err) {
            console.error(err);
            return json({error: 'Server error'}, 500, cors);
        }
    }
};

async function listScores(url, env, cors) {
    const mode = url.searchParams.get('mode') || 'normal';
    if (!MODES.has(mode)) return json({error: 'Unknown mode'}, 400, cors);

    const limit = clampInt(url.searchParams.get('limit'), 1, MAX_LIMIT, 5);
    const {results} = await env.DB.prepare(
        `SELECT id, username, score, note, mode, created_at
         FROM scores
         WHERE mode = ?
         ORDER BY score DESC, created_at ASC
         LIMIT ?`
    ).bind(mode, limit).all();

    return json({data: results}, 200, {...cors, 'Cache-Control': 'no-store'});
}

async function createScore(request, env, cors) {
    let body;
    try {
        body = await request.json();
    } catch {
        return json({error: 'Invalid JSON'}, 400, cors);
    }

    const username = cleanText(body.username, MAX_NAME) || 'Anonymous';
    const note = cleanText(body.note, MAX_NOTE);
    const mode = typeof body.mode === 'string' ? body.mode : 'normal';
    const score = Number(body.score);

    if (!MODES.has(mode)) return json({error: 'Unknown mode'}, 400, cors);
    if (!Number.isInteger(score) || score < 1 || score > MAX_SCORE) {
        return json({error: 'Invalid score'}, 400, cors);
    }
    if (note && /(https?:\/\/|www\.|\.(com|net|org|io|gg|xyz|ru)\b)/i.test(note)) {
        return json({error: 'Links are not allowed in notes'}, 400, cors);
    }

    const ipHash = await hashIp(request, env);

    // Simple abuse limits, keyed on a salted hash of the IP (the IP itself is never stored).
    const recent = await env.DB.prepare(
        `SELECT
             SUM(created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)) AS burst,
             COUNT(*) AS daily
         FROM scores
         WHERE ip_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')`
    ).bind(`-${COOLDOWN_SECONDS} seconds`, ipHash).first();

    if ((recent?.burst || 0) > 0) {
        return json({error: 'Slow down! Try again in a few seconds.'}, 429, cors);
    }
    if ((recent?.daily || 0) >= DAILY_LIMIT_PER_IP) {
        return json({error: 'Daily submission limit reached.'}, 429, cors);
    }

    const inserted = await env.DB.prepare(
        `INSERT INTO scores (username, score, mode, note, ip_hash)
         VALUES (?, ?, ?, ?, ?)
         RETURNING id, username, score, note, mode, created_at`
    ).bind(username, score, mode, note || null, ipHash).first();

    const rankRow = await env.DB.prepare(
        `SELECT COUNT(*) + 1 AS rank FROM scores WHERE mode = ? AND score > ?`
    ).bind(mode, score).first();

    return json({data: {...inserted, rank: rankRow.rank}}, 201, cors);
}

async function deleteScore(request, env, cors, id) {
    const token = env.ADMIN_TOKEN;
    const auth = request.headers.get('Authorization') || '';
    if (!token || !(await safeEqual(auth, `Bearer ${token}`))) {
        return json({error: 'Not found'}, 404, cors);
    }
    const res = await env.DB.prepare('DELETE FROM scores WHERE id = ?').bind(id).run();
    return json({deleted: res.meta.changes}, 200, cors);
}

// ---------- helpers ----------

function cleanText(value, max) {
    if (typeof value !== 'string') return '';
    const cleaned = value
        .normalize('NFC')
        .replace(/\s+/g, ' ') // newlines/tabs become single spaces
        .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '') // drop remaining control/format chars
        .trim();
    return Array.from(cleaned).slice(0, max).join('').trim();
}

function clampInt(value, min, max, fallback) {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

async function hashIp(request, env) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const salt = env.IP_SALT || 'gap-the-bulls';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + ip));
    return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function safeEqual(a, b) {
    const enc = new TextEncoder();
    const [ha, hb] = await Promise.all([
        crypto.subtle.digest('SHA-256', enc.encode(a)),
        crypto.subtle.digest('SHA-256', enc.encode(b))
    ]);
    const x = new Uint8Array(ha);
    const y = new Uint8Array(hb);
    let diff = 0;
    for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
    return diff === 0;
}

function corsHeaders(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
    let allowOrigin = '*';
    if (!allowed.includes('*')) {
        allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
    }
    return {
        'Access-Control-Allow-Origin': allowOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
    };
}

function json(data, status, headers) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {'Content-Type': 'application/json; charset=utf-8', ...headers}
    });
}
