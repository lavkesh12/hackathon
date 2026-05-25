const express = require('express');
const router = express.Router();
const gemini = require('../agent/gemini');

router.post('/analyze', async (req, res) => {
    let { url } = req.body;
    
    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    if (!url.startsWith('http')) {
        url = 'https://' + url;
    }

    try {
        // Fetch the raw HTML of the website
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PerfPilot/1.0'
            }
        });
        
        if (!response.ok) {
            throw new Error(`Failed to fetch website. HTTP Status: ${response.status}`);
        }
        
        const htmlText = await response.text();
        
        // Truncate HTML to avoid hitting token limits (first 25,000 characters usually covers head and main body structure)
        const truncatedHtml = htmlText.substring(0, 25000);

        // Call Gemini to act as a static HTML performance analyzer
        const aiRecommendation = await gemini.generateAIFix('raw_html', { url: url, html: truncatedHtml });

        res.json({
            url: url,
            aiRecommendation: aiRecommendation || "Failed to generate AI analysis."
        });

    } catch (error) {
        console.error('[Synthetic] Raw HTML Analysis failed:', error.message);
        res.status(500).json({ error: 'Failed to analyze URL. ' + error.message });
    }
});

module.exports = router;
