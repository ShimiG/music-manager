// Deleting custom playlists and taking tracks out of them, against a real
// database: what matters is which rows are gone and which are still there.
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../app');
const cloudSync = require('../services/cloud/sync');

const authFor = (userId) => ({ Authorization: `Bearer ${jwt.sign({ userId, purpose: 'session' }, process.env.JWT_SECRET, { expiresIn: '1h' })}` });
const me = authFor(1);
const someoneElse = authFor(2);

let tmp;
let db;
let touch;

const create = async (name, auth = me) => (await request(app).post('/api/custom-playlists').set(auth).send({ name })).body.id;
const add = (id, externalId, sourceName = 'youtube', auth = me) =>
    request(app).post(`/api/custom-playlists/${id}/tracks`).set(auth).send({ sourceName, externalId, title: `${sourceName} ${externalId}` });
const titles = async (id, auth = me) => (await request(app).get(`/api/custom-playlists/${id}/tracks`).set(auth)).body.map((t) => t.title);
const names = async (auth = me) => (await request(app).get('/api/custom-playlists').set(auth)).body.map((p) => p.name).sort();
const count = async (table) => (await db.get(`SELECT COUNT(*) AS n FROM ${table}`)).n;

beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-delete-'));
    db = await require('../config/db')(path.join(tmp, 'database.sqlite'));
    await db.run(`INSERT INTO users (id, username, password) VALUES (1, 'me', 'x'), (2, 'other', 'x')`);
    app.locals.db = db;
    touch = jest.spyOn(cloudSync, 'touch').mockImplementation(() => {});
});

afterEach(async () => {
    jest.restoreAllMocks();
    await db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
});

describe('DELETE /api/custom-playlists/:playlistId', () => {
    it('deletes the playlist and its entries, and leaves everything else', async () => {
        const gone = await create('Gone');
        const kept = await create('Kept');
        await add(gone, 'a');
        await add(gone, 'b');
        await add(kept, 'a');
        touch.mockClear();

        const res = await request(app).delete(`/api/custom-playlists/${gone}`).set(me);

        expect(res.statusCode).toBe(204);
        expect(await names()).toEqual(['Kept']);
        expect(await titles(kept)).toEqual(['youtube a']);
        expect(await count('playlist_tracks')).toBe(1);
        expect(await count('tracks')).toBe(2); // shared with history and other playlists
        expect(touch).toHaveBeenCalledWith(1, ['playlists', 'playlist_tracks']);
    });

    it("answers 404 for another user's playlist, and does not touch it", async () => {
        const theirs = await create('Theirs', someoneElse);
        await add(theirs, 'a', 'youtube', someoneElse);
        touch.mockClear();

        const res = await request(app).delete(`/api/custom-playlists/${theirs}`).set(me);

        expect(res.statusCode).toBe(404);
        expect(await names(someoneElse)).toEqual(['Theirs']);
        expect(await titles(theirs, someoneElse)).toEqual(['youtube a']);
        expect(touch).not.toHaveBeenCalled();
    });

    it('answers 404 when it is already gone or the id is not one, and 401 without a login', async () => {
        const id = await create('Once');
        expect((await request(app).delete(`/api/custom-playlists/${id}`)).statusCode).toBe(401);
        expect((await request(app).delete(`/api/custom-playlists/${id}`).set(me)).statusCode).toBe(204);
        expect((await request(app).delete(`/api/custom-playlists/${id}`).set(me)).statusCode).toBe(404);
        expect((await request(app).delete('/api/custom-playlists/abc').set(me)).statusCode).toBe(404);
    });
});

describe('DELETE /api/custom-playlists/:playlistId/tracks/:source/:externalId', () => {
    it('takes that track out of that playlist only', async () => {
        const mix = await create('Mix');
        const other = await create('Other');
        for (const id of ['a', 'b', 'c']) await add(mix, id);
        await add(other, 'b');
        touch.mockClear();

        const res = await request(app).delete(`/api/custom-playlists/${mix}/tracks/youtube/b`).set(me);

        expect(res.statusCode).toBe(204);
        expect(await titles(mix)).toEqual(['youtube a', 'youtube c']);
        expect(await titles(other)).toEqual(['youtube b']);
        expect(touch).toHaveBeenCalledWith(1, ['playlists', 'playlist_tracks']);
    });

    it('tells apart two sources that use the same id', async () => {
        const mix = await create('Mix');
        await add(mix, '42', 'soundcloud');
        await add(mix, '42', 'deezer');

        await request(app).delete(`/api/custom-playlists/${mix}/tracks/deezer/42`).set(me);

        expect(await titles(mix)).toEqual(['soundcloud 42']);
    });

    it('handles an id with a slash in it', async () => {
        const mix = await create('Mix');
        await add(mix, 'a/b?c');
        const res = await request(app).delete(`/api/custom-playlists/${mix}/tracks/youtube/${encodeURIComponent('a/b?c')}`).set(me);
        expect(res.statusCode).toBe(204);
        expect(await titles(mix)).toEqual([]);
    });

    it('lets a removed track be added again, at the end', async () => {
        const mix = await create('Mix');
        await add(mix, 'a');
        await add(mix, 'b');
        await request(app).delete(`/api/custom-playlists/${mix}/tracks/youtube/a`).set(me);
        expect((await add(mix, 'a')).statusCode).toBe(201);
        expect(await titles(mix)).toEqual(['youtube b', 'youtube a']);
    });

    it("answers 404 for another user's playlist, and does not touch it", async () => {
        const theirs = await create('Theirs', someoneElse);
        await add(theirs, 'a', 'youtube', someoneElse);

        const res = await request(app).delete(`/api/custom-playlists/${theirs}/tracks/youtube/a`).set(me);

        expect(res.statusCode).toBe(404);
        expect(res.body.error).toBe('Playlist not found');
        expect(await titles(theirs, someoneElse)).toEqual(['youtube a']);
    });

    it('answers 404 for a track that is not in it, and 401 without a login', async () => {
        const mix = await create('Mix');
        await add(mix, 'a');
        touch.mockClear();
        expect((await request(app).delete(`/api/custom-playlists/${mix}/tracks/youtube/zzz`).set(me)).body.error).toBe('Track is not in this playlist');
        expect((await request(app).delete(`/api/custom-playlists/${mix}/tracks/napster/a`).set(me)).statusCode).toBe(404);
        expect((await request(app).delete(`/api/custom-playlists/${mix}/tracks/youtube/a`)).statusCode).toBe(401);
        expect(await titles(mix)).toEqual(['youtube a']);
        expect(touch).not.toHaveBeenCalled();
    });
});
