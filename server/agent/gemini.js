const { GoogleGenerativeAI } = require('@google/generative-ai');

let ai = null;

// Initialize the Google Gen AI client
function initGemini() {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here') {
        ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        console.log('[Agent] Google Gemini API initialized successfully.');
    } else {
        console.warn('[Agent] WARNING: GEMINI_API_KEY is not set or invalid. Falling back to static recommendations.');
    }
}

// Call this immediately to initialize if the key is available on startup
initGemini();

/**
 * Generates a fix recommendation using Gemini AI based on context and metric data.
 * @param {string} promptType - 'metric', 'regression', 'slow_page', or 'errors'
 * @param {object} data - Contextual data related to the issue
 * @returns {Promise<string|null>} - The markdown response from the AI, or null if AI is unavailable
 */
async function generateAIFix(promptType, data) {
    if (!ai) return null;

    try {
        let prompt = `You are an expert Frontend Performance Engineer. Analyze the following issue and provide a highly specific, actionable fix for the engineering team. Format your response in clean Markdown. Keep it concise but comprehensive. Focus on modern web development best practices.\n\n`;

        switch (promptType) {
            case 'metric':
                prompt += `Issue: The core web vital ${data.metric.toUpperCase()} is currently ${data.level}.
Current Value: ${data.currentVal}
Please explain what might be causing this specific metric to be poor and list 3-5 technical steps to optimize it.`;
                break;
            
            case 'regression':
                prompt += `Issue: A performance regression has been detected for ${data.metric.toUpperCase()}.
Baseline Value: ${data.baseline}
Current Value: ${data.current}
The metric has degraded by ${(((data.current - data.baseline) / data.baseline) * 100).toFixed(1)}%.
Suggest a debugging strategy to find the root cause of this regression, considering recent deployments and common culprits for this metric.`;
                break;
                
            case 'slow_page':
                prompt += `Issue: The page at URL '${data.url}' is loading very slowly.
Average LCP for this page: ${(data.avgLcp / 1000).toFixed(1)}s
Provide page-level optimization strategies to speed up the Largest Contentful Paint for a specific route like this.`;
                break;

            case 'errors':
                prompt += `Issue: High frequency of JavaScript errors detected.
Total Errors (24h): ${data.stats.total}
Critical Errors (24h): ${data.stats.critical}
Current Rate: ${data.stats.rate} errors/minute
Provide a strategy to triage, debug, and fix a sudden spike in critical frontend JavaScript errors.`;
                break;
                
            case 'raw_html':
                prompt += `Task: Perform a static performance audit on the following raw HTML snippet from the URL: ${data.url}
Identify missing performance best practices (e.g., lack of <link rel="preload"> for LCP images, synchronous render-blocking scripts in the <head>, missing width/height attributes on images causing CLS).
Provide a structured report with estimated impact and exact code suggestions to fix the issues.
Here is the raw HTML snippet:
---
${data.html}
---`;
                break;
        }

        const model = ai.getGenerativeModel({ model: "gemini-2.5-flash" });
        const result = await model.generateContent(prompt);
        return result.response.text();
    } catch (error) {
        console.error('[Agent] Gemini API Error:', error.message);
        return null;
    }
}

module.exports = {
    initGemini,
    generateAIFix
};
