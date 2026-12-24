import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customPlaylistPath, customPlaylistTrackPath, deletedToast, removedToast } from './customPlaylists.js';

test('a track is addressed by its own source and id, not by the playlist source', () => {
    assert.equal(customPlaylistPath(7), '/api/custom-playlists/7');
    assert.equal(customPlaylistTrackPath(7, { source: 'youtube', id: 'dQw4w9WgXcQ' }), '/api/custom-playlists/7/tracks/youtube/dQw4w9WgXcQ');
});

test('ids with characters that mean something in an address are escaped', () => {
    assert.equal(customPlaylistTrackPath(7, { source: 'audius', id: 'a/b?c#d' }), '/api/custom-playlists/7/tracks/audius/a%2Fb%3Fc%23d');
});

test('toasts name what went', () => {
    assert.equal(deletedToast('Road Trip'), 'Deleted “Road Trip”.');
    assert.equal(removedToast('Roads', 'Road Trip'), 'Removed “Roads” from Road Trip.');
    assert.equal(removedToast('', 'Road Trip'), 'Removed “this track” from Road Trip.');
});
