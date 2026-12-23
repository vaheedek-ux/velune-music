export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(503).json({ error: 'YouTube API key is not configured. Add YOUTUBE_API_KEY in Vercel project settings.' });
  if (q.length < 2) return res.status(200).json({ items: [] });
  try {
    const params = new URLSearchParams({ part:'snippet', type:'video', videoCategoryId:'10', videoEmbeddable:'true', maxResults:'12', regionCode:'IN', relevanceLanguage:'en', q, key });
    const response = await fetch('https://www.googleapis.com/youtube/v3/search?' + params.toString());
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data?.error?.message || 'YouTube API request failed.' });
    const items = (data.items || []).filter(item => item.id?.videoId && item.snippet).map(item => ({ id:item.id.videoId, title:item.snippet.title, channelTitle:item.snippet.channelTitle, thumbnail:item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || '' }));
    return res.status(200).json({ items });
  } catch { return res.status(500).json({ error: 'Unable to reach YouTube right now. Please try again.' }); }
}
