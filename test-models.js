const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

async function run() {
    try {
        const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        // The SDK doesn't always expose listModels directly easily in older versions, 
        // but we can try fetching it via standard fetch to the REST API if needed,
        // or just try to instantiate 'gemini-1.5-pro' and see if it works.
        
        // Let's just hit the REST API directly to be safe
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`);
        const data = await response.json();
        const names = data.models.map(m => m.name);
        console.log(names.join('\\n'));
    } catch (err) {
        console.error(err);
    }
}
run();
