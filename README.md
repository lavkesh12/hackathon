# PerfPilot: AI-Powered Frontend Performance Agent

## 🛑 The Problem
**Engineering teams often discover frontend performance issues only after users complain about slow experiences.** Traditional monitoring tools provide overwhelming dashboards with raw numbers, leaving developers confused about what is actually causing the slowdown (e.g., LCP spikes, Layout Shifts) and how to fix it. 

## 💡 Our Solution
**PerfPilot** is an AI agent that monitors frontend metrics (like load times, CLS, LCP, and JS errors) in real-time, instantly identifies performance regressions, and acts as a senior engineer by automatically suggesting specific code optimizations to fix the root cause.

## ✨ Features
*   **Real-User Monitoring (RUM):** A lightweight JavaScript SDK that securely captures Core Web Vitals and JavaScript errors from live users.
*   **AI Performance Agent:** Powered by Google Gemini, the agent analyzes your metrics and errors to generate actionable, markdown-formatted code fixes.
*   **Live Synthetic Tester:** Enter any public URL to instantly fetch its raw HTML and have Gemini perform a static performance architecture audit.
*   **Multi-Site Comparison:** Track performance across different environments (e.g., staging vs. production) in one unified dashboard.
*   **Glassmorphism UI:** A beautiful, responsive, and modern Vanilla CSS dashboard.

## 🚀 Getting Started

### Prerequisites
*   Node.js (v18+)
*   MongoDB running locally or via MongoDB Atlas
*   A free Google Gemini API Key

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/lavkesh12/hackathon.git
   cd hackathon
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Create a `.env` file in the root directory and add your credentials:
   ```env
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/perfpilot
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

4. **(Optional) Seed Mock Data:**
   To populate the dashboard with realistic charts immediately for demo purposes:
   ```bash
   node seed.js
   ```

5. **Start the Agent:**
   ```bash
   npm run dev
   ```

6. **View the Dashboard:**
   Open your browser and navigate to `http://localhost:3000`.

## 🛠️ Tech Stack
*   **Frontend:** HTML5, Vanilla JS, CSS3 (Glassmorphism)
*   **Backend:** Node.js, Express.js
*   **Database:** MongoDB, Mongoose
*   **AI / LLM:** Google Generative AI (Gemini 2.5 Flash)
*   **Real-time:** WebSockets
