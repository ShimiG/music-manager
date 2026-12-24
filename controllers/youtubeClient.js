const { auth, youtube } = require('@googleapis/youtube');

// Builds a YouTube Data API client authenticated with a user's Google OAuth
// access token (used by providers/youtube.js).
function getYouTubeClient(token) {
    if (!token) throw new Error('No token provided');
    const oauth2Client = new auth.OAuth2();
    oauth2Client.setCredentials({ access_token: token });
    return youtube({ version: 'v3', auth: oauth2Client });
}

module.exports = { getYouTubeClient };
