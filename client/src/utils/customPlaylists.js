// Addresses and wording for changing a custom playlist, kept free of browser
// APIs so they can be tested with Node's own test runner.
const enc = encodeURIComponent;

export const customPlaylistPath = (playlistId) => `/api/custom-playlists/${enc(playlistId)}`;

/** One track in a playlist: named by its own source and its id there. */
export const customPlaylistTrackPath = (playlistId, track) =>
    `${customPlaylistPath(playlistId)}/tracks/${enc(track.source)}/${enc(track.id)}`;

export const deletedToast = (name) => `Deleted “${name}”.`;
export const removedToast = (title, name) => `Removed “${title || 'this track'}” from ${name}.`;
