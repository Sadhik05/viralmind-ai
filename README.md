# ViralMind AI - Social Media Growth Copilot 🚀

ViralMind AI is an advanced, AI-powered social media growth engine designed specifically for **Growth Marketing**. It enables creators, digital marketers, and agencies to generate optimized copy, discover trending hashtags, draw custom design-styled visual assets, chat with a strategic marketing coach, and run campaigns through a **Retrieval-Augmented Generation (RAG) Virality Predictor** to forecast expected reach and engagement before publishing.

---

## 🏗️ Project Architecture & Design Philosophy

ViralMind AI uses a cohesive dark-themed glassmorphic design utilizing **EJS (Embedded JavaScript)** for template rendering, **Express.js** for the backend router, and a robust dual-database layer with **MongoDB Atlas** and an offline JSON file-based database fallback (**Mock Mongoose**). 

The AI capabilities are powered by serverless inference endpoints:
- **Text Generation (Captions & Hashtags)**: Querying `meta-llama/Llama-3.1-8B-Instruct` via the whitelisted Hugging Face API Router.
- **Image Generation (Visual Assets)**: Querying `stabilityai/stable-diffusion-xl-base-1.0` with an automatic fallback pipeline to `Pollinations AI` for instant prompt painting.
- **Virality Predictor (RAG Engine)**: Analyzes content against a live database of trending keywords, popular hooks, and hashtag reaches, providing optimization audits.

---

## 🛠️ Technology Stack

- **Backend**: Node.js, Express.js
- **Frontend Templates**: EJS, HTML5 (Semantic Structure)
- **Styling & Assets**: Bootstrap 5, Vanilla CSS, FontAwesome 6 (Icons)
- **Data Visualization**: Chart.js (Dashboard performance graphs), Plotly.js (Virality breakdown charts)
- **Database**: Mongoose / MongoDB Atlas (with a custom localized filesystem JSON fallback for offline runs)
- **AI Models**: Hugging Face Serverless Inference (`Llama-3.1-8B`, `SDXL 1.0`), Pollinations AI

---

## 📂 File-by-File Technical Blueprint

Below is the complete file structure of ViralMind AI and how each component operates:

### 💼 AI Services Layer (`/ai`)
- **[`captionGenerator.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/ai/captionGenerator.js)**:
  Integrates with the Hugging Face Router endpoint to generate social media copy. Accepts `topic`, `industry`, and `tone` parameters. Includes structured prompts instructing the model to generate engaging, click-worthy captions matching the selected tone.
- **[`hashtagGenerator.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/ai/hashtagGenerator.js)**:
  Connects to Hugging Face to generate niche-relevant hashtags. It extracts tags and assigns simulated organic reach metrics dynamically.
- **[`imageGenerator.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/ai/imageGenerator.js)**:
  Handles AI image generation. It queries SDXL base model. If the API is rate-limited, offline, or returns errors, it automatically sanitizes the prompt and uses `Pollinations AI` as an instant generation fallback.

### 🌐 Server & Routing (`/server`)
- **[`server.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/server/server.js)**:
  The entry point of the backend application. Sets up middleware, EJS layouts, parses JSON/URL-encoded forms, sets static asset directories (`/static` and `/client/assets`), and redirects require paths for `mongoose` to `mockMongoose` if Atlas is unavailable.
- **[`routes/tools.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/server/routes/tools.js)**:
  The controller engine of the app. Implements:
  - User authorization (`/auth/register`, `/auth/login`, `/auth/logout`) and session security token checks.
  - CRUD operations for captions, hashtags, and images.
  - The **RAG Virality Simulator (`/predict/analyze`)**: Resolves the campaign category from industry metadata (e.g. `Fitness` vs `Tech`), matches the copy against active RAG trends, evaluates formatting, computes virality scores and reach, logs the prediction in MongoDB, and outputs actionable recommendations.
  - Marketing Coach chatbot API socket.
  - Trending databases uploads parser (`/predict/upload-trends`).

### 🗄️ Database Models (`/server/models`) & Connection (`/database`)
- **[`models/User.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/server/models/User.js)**:
  Defines registration credentials schema (name, email, password, salt hashes).
- **[`models/SavedItem.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/server/models/SavedItem.js)**:
  Stores generated assets. Types: `caption`, `hashtag`, `image`. Holds content, labels, style tags, and target industry metadata.
- **[`models/Prediction.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/server/models/Prediction.js)**:
  Logs analyzed campaigns. Stores caption text, hashtag lists, computed virality scores, estimated likes/comments/saves/shares, category, and date of simulation.
- **[`database/mongodb.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/database/mongodb.js)**:
  Initializes standard connection parameters to MongoDB Atlas.
- **[`database/mockMongoose.js`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/database/mockMongoose.js)**:
  Surrogate Mongoose driver. If MongoDB Atlas credentials are not set or there are connection failures, it intercepts database queries and writes records directly to local JSON files in the project workspace to ensure seamless offline usage.

### 🎨 View Templates (`/client/templates`)
- **[`base.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/base.ejs)**:
  Master layout wrapper. Declares core styling color tokens, loads fonts, styles sidebar navigations, and implements global loader animations.
- **[`dashboard.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/dashboard.ejs)**:
  Home overview panel. Fetches user predictions dynamically, renders a performance growth line chart using **Chart.js**, and displays the dynamic creative workflow checklist.
- **[`caption.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/caption.ejs)**:
  Interactive editor to draft marketing copy. Contains tone configurations and a direct one-click save-to-dashboard database action.
- **[`hashtag.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/hashtag.ejs)**:
  Portal to search and extract trending hashtags for specific niches. Displays reach graphs and copy buttons.
- **[`image.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/image.ejs)**:
  Visual creative studio. Prompts the user for style aesthetics (Isometric, Cyberpunk, Photorealistic, Minimalist) and paints images, supporting download links.
- **[`predict.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/predict.ejs)**:
  Virality analysis cockpit. Let users select a saved caption, saved hashtag list, and saved visual asset from dropdowns to run predictions, rendering Plotly charts.
- **[`chatbot.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/chatbot.ejs)**:
  Interactive console for the AI Marketing Coach.
- **[`trends.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/trends.ejs)**:
  Administrative index dashboard displaying search popularity keywords and volume trends.
- **[`login.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/login.ejs)** & **[`register.ejs`](file:///c:/Users/sadhi/OneDrive/Desktop/second_project/client/templates/register.ejs)**:
  Premium user entry and authentication forms.

---

## ⚡ How the RAG Prediction Engine Works

The virality predictor calculates performance metrics using a custom weighted algorithm:

```
Score = Base (55) + Keywords Boost (RAG) + Hashtags Boost (RAG) + Hook Match + Visual Style Boost
```

1. **RAG Keyword Match (up to +18.5)**:
   The backend scans the caption text against trending search keywords associated with the campaign category (e.g. matching `progressive overload` for a *Fitness* post or `ai agents` for *Tech*).
2. **Hashtags Alignment (up to +15.0)**:
   Compares user hashtags against current high-reach hashtags in the database.
3. **Hook Evaluation (up to +12.0)**:
   Checks if the copy opens with click-worthy viral hooks (e.g., `"Why you need to..."` or `"The truth about..."`).
4. **Visual Style Match (up to +10.0)**:
   Awards points if the chosen creative image style matches the target industry profile.
5. **Audits & Recommendations**:
   Produces live formatting reviews (density of emojis, paragraphs length, structural layout) and generates optimization suggestions.
6. **Analytics Persistence**:
   Creates a new log database record. The dashboard page pulls these logs and plots them onto expected reach and engagement timelines.

---

## 🚀 Setup & Launch Instructions

### 1. Configure Credentials
Create a `.env` file in the project's root folder:
```env
PORT=5000
JWT_SECRET=yoursecrettokenkey
HUGGINGFACE_API_KEY=your_huggingface_token_here
MONGO_URI=your_mongodb_connection_string_optional
```

### 2. Install Project Dependencies
Run in your terminal:
```bash
npm install
```

### 3. Run the Development Server
Launch the application:
```bash
npm run dev
```
Open `http://localhost:5000` in your web browser. Follow the visual workflow steps to draft copy, generate images, predict virality, and monitor analytics.
