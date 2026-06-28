const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { generateCaption } = require('../../ai/captionGenerator');
const { generateImage } = require('../../ai/imageGenerator');
const { generateHashtags } = require('../../ai/hashtagGenerator');
const SavedItem = require('../models/SavedItem');
const User = require('../models/User');
const Prediction = require('../models/Prediction');

// Helper to extract cookies manually
const getCookie = (req, name) => {
    const list = {};
    const rc = req.headers.cookie;
    if (rc) {
        rc.split(';').forEach(cookie => {
            const parts = cookie.split('=');
            list[parts.shift().trim()] = decodeURI(parts.join('='));
        });
    }
    return list[name];
};

// Auth middleware
const protect = async (req, res, next) => {
    const token = getCookie(req, 'token');
    
    if (!token) {
        if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
            return res.status(401).json({ success: false, error: 'Not authorized, login required' });
        }
        return res.redirect('/auth/login');
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretkey');
        const user = await User.findById(decoded.id).select('-password');
        if (!user) {
            res.setHeader('Set-Cookie', 'token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT;');
            if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
                return res.status(401).json({ success: false, error: 'User not found' });
            }
            return res.redirect('/auth/login');
        }
        req.user = user;
        res.locals.user = user; // Expose to templates
        next();
    } catch (error) {
        console.error('Auth middleware error:', error.message);
        res.setHeader('Set-Cookie', 'token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT;');
        if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
            return res.status(401).json({ success: false, error: 'Token invalid' });
        }
        return res.redirect('/auth/login');
    }
};

// Public Routes

// Register
router.get('/auth/register', (req, res) => {
    res.render('register', { activePage: 'register', user: null, error: null });
});

router.post('/auth/register', async (req, res) => {
    const { name, email, password } = req.body;
    try {
        let userExists = await User.findOne({ email });
        if (userExists) {
            return res.render('register', { activePage: 'register', user: null, error: 'Email already registered' });
        }
        const user = new User({ name, email, password });
        await user.save();
        res.redirect('/auth/login?registered=true');
    } catch (error) {
        console.error('Registration error:', error.message);
        res.render('register', { activePage: 'register', user: null, error: 'Server error, try again.' });
    }
});

// Login
router.get('/auth/login', (req, res) => {
    const registered = req.query.registered === 'true';
    res.render('login', { activePage: 'login', user: null, error: null, successMsg: registered ? 'Registration successful! Please login.' : null });
});

router.post('/auth/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const user = await User.findOne({ email });
        if (!user) {
            return res.render('login', { activePage: 'login', user: null, error: 'Invalid credentials', successMsg: null });
        }
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.render('login', { activePage: 'login', user: null, error: 'Invalid credentials', successMsg: null });
        }
        
        // Generate Token
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'supersecretkey', { expiresIn: '30d' });
        res.setHeader('Set-Cookie', `token=${token}; Path=/; HttpOnly; Max-Age=${30 * 24 * 60 * 60}`);
        res.redirect('/dashboard');
    } catch (error) {
        console.error('Login error:', error.message);
        res.render('login', { activePage: 'login', user: null, error: 'Server error, try again.', successMsg: null });
    }
});

// Logout
router.get('/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', 'token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT;');
    res.redirect('/');
});

// Apply Protection Middleware
router.use(['/dashboard', '/predict', '/caption', '/image', '/hashtag', '/chatbot', '/trends', '/caption/save', '/hashtag/save', '/image/save', '/saved-item/delete'], protect);

// Dashboard Overview - Welcome Message & Guide
router.get('/dashboard', async (req, res) => {
    try {
        const predictions = await Prediction.find({ user_id: req.user._id }).sort({ createdAt: 1 }).limit(10);
        res.render('dashboard', { 
            activePage: 'dashboard', 
            user: req.user,
            predictions
        });
    } catch (error) {
        console.error('Error loading dashboard:', error.message);
        res.render('dashboard', { 
            activePage: 'dashboard', 
            user: req.user,
            predictions: []
        });
    }
});



// Standalone Virality Predictor with RAG Trend Analysis
const fs = require('fs');
const path = require('path');

const categoryTrends = {
    fitness: {
        trends: [
            { keyword: 'progressive overload', boost: 18.5, reason: 'Key weight training methodology trending among gym-goers.' },
            { keyword: 'active recovery', boost: 15.0, reason: 'Focus on rest days and mobility workouts is growing.' },
            { keyword: 'macro tracking', boost: 14.2, reason: 'High interest in tracking nutrition and proteins.' },
            { keyword: 'hybrid training', boost: 12.0, reason: 'Combining running and strength training is highly viral.' }
        ],
        viralHashtags: [
            { tag: '#fitness', reach: 890000 },
            { tag: '#workout', reach: 560000 },
            { tag: '#gym', reach: 450000 },
            { tag: '#health', reach: 380000 },
            { tag: '#wellness', reach: 240000 },
            { tag: '#fitlife', reach: 180000 }
        ]
    },
    technology: {
        trends: [
            { keyword: 'ai agents', boost: 16.2, reason: 'Autonomous assistants executing full workflows are replacing manual tools.' },
            { keyword: 'social search', boost: 14.0, reason: 'Audiences bypassing search engines to use social discovery.' },
            { keyword: 'micro-dramas', boost: 18.5, reason: 'Short-form social-first video series are reshaping digital entertainment.' },
            { keyword: 'frictionless checkout', boost: 11.5, reason: 'Seamless in-app shopping is driving high commerce conversion.' }
        ],
        viralHashtags: [
            { tag: '#tech', reach: 219225 },
            { tag: '#ai', reach: 46747 },
            { tag: '#coding', reach: 249235 },
            { tag: '#developer', reach: 40903 },
            { tag: '#future', reach: 262346 },
            { tag: '#software', reach: 253450 }
        ]
    },
    fashion: {
        trends: [
            { keyword: 'capsule wardrobe', boost: 17.5, reason: 'Minimalist style choices focusing on sustainable versatile outfits.' },
            { keyword: 'aesthetic wear', boost: 15.2, reason: 'Visual content highlighting carefully matched style palettes.' },
            { keyword: 'thrift finds', boost: 13.0, reason: 'Eco-conscious vintage clothing and thriting videos.' }
        ],
        viralHashtags: [
            { tag: '#fashion', reach: 720000 },
            { tag: '#style', reach: 540000 },
            { tag: '#beauty', reach: 430000 },
            { tag: '#outfit', reach: 310000 },
            { tag: '#lifestyle', reach: 290000 }
        ]
    },
    business: {
        trends: [
            { keyword: 'solopreneur', boost: 19.0, reason: 'Rise in single-operator businesses using automation to scale.' },
            { keyword: 'inbound marketing', boost: 15.5, reason: 'Focus on content creation that draws organic customer interest.' },
            { keyword: 'customer retention', boost: 13.0, reason: 'Prioritizing existing clients over expensive acquisition.' }
        ],
        viralHashtags: [
            { tag: '#business', reach: 680000 },
            { tag: '#marketing', reach: 510000 },
            { tag: '#startup', reach: 420000 },
            { tag: '#growth', reach: 380000 },
            { tag: '#entrepreneur', reach: 310000 }
        ]
    }
};

const getTrendsData = () => {
    try {
        const trendsPath = path.resolve(__dirname, '../../data/trends.json');
        if (fs.existsSync(trendsPath)) {
            const raw = fs.readFileSync(trendsPath, 'utf8');
            return JSON.parse(raw);
        }
    } catch (e) {
        console.error('Error reading trends data:', e.message);
    }
    return { trends: [], viralHashtags: [], hooks: [] };
};

router.get('/predict', async (req, res) => {
    try {
        const savedItems = await SavedItem.find({ user_id: req.user._id }).sort({ createdAt: -1 });
        const captions = savedItems.filter(item => item.type === 'caption');
        const hashtags = savedItems.filter(item => item.type === 'hashtag');
        const images = savedItems.filter(item => item.type === 'image');
        
        const trendsData = getTrendsData();

        res.render('predict', { 
            activePage: 'predict', 
            user: req.user,
            captions,
            hashtags,
            images,
            trendsData
        });
    } catch (error) {
        console.error('Error loading predict page:', error.message);
        res.status(500).send('Server Error');
    }
});

router.post('/predict/analyze', async (req, res) => {
    try {
        const { captionId, hashtagId, imageId } = req.body;
        
        const captionItem = await SavedItem.findOne({ _id: captionId, user_id: req.user._id });
        const hashtagItem = await SavedItem.findOne({ _id: hashtagId, user_id: req.user._id });
        const imageItem = imageId ? await SavedItem.findOne({ _id: imageId, user_id: req.user._id }) : null;

        if (!captionItem || !hashtagItem) {
            return res.status(400).json({ success: false, error: 'Caption and Hashtags are required for analysis.' });
        }

        const caption = captionItem.content;
        const hashtags = hashtagItem.content;
        const style = imageItem ? (imageItem.metadata.style || '') : '';

        let industryVal = '';
        if (captionItem.metadata && captionItem.metadata.industry) {
            industryVal = captionItem.metadata.industry.toLowerCase();
        } else if (hashtagItem.metadata && hashtagItem.metadata.industry) {
            industryVal = hashtagItem.metadata.industry.toLowerCase();
        }

        let category = 'general';
        if (industryVal.includes('fit') || industryVal.includes('gym') || industryVal.includes('health') || industryVal.includes('wellness') || industryVal.includes('workout')) {
            category = 'fitness';
        } else if (industryVal.includes('tech') || industryVal.includes('ai') || industryVal.includes('software') || industryVal.includes('developer') || industryVal.includes('code')) {
            category = 'technology';
        } else if (industryVal.includes('fashion') || industryVal.includes('style') || industryVal.includes('lifestyle') || industryVal.includes('beauty')) {
            category = 'fashion';
        } else if (industryVal.includes('business') || industryVal.includes('marketing') || industryVal.includes('startup') || industryVal.includes('sales')) {
            category = 'business';
        }

        const trendsData = getTrendsData();
        if (categoryTrends[category]) {
            trendsData.trends = categoryTrends[category].trends;
            trendsData.viralHashtags = categoryTrends[category].viralHashtags;
        }
        
        let score = 55; // Base default score
        const matchedTrends = [];
        const matchedHashtags = [];
        const matchedHooks = [];
        const recommendations = [];

        // 1. Match Keywords against trends
        let keywordsBoost = 0;
        (trendsData.trends || []).forEach(trend => {
            const regex = new RegExp(`\\b${trend.keyword}\\b`, 'i');
            if (regex.test(caption)) {
                const boostVal = parseFloat(trend.boost) || 10;
                score += boostVal;
                keywordsBoost += boostVal;
                matchedTrends.push({
                    keyword: trend.keyword,
                    boost: boostVal,
                    reason: trend.reason
                });
            } else {
                recommendations.push({
                    type: 'keyword',
                    text: `Integrate the keyword "${trend.keyword}" to align with current trends.`,
                    tip: trend.reason,
                    potentialBoost: parseFloat(trend.boost) || 10
                });
            }
        });

        // 2. Match Hooks
        let hooksBoost = 0;
        (trendsData.hooks || []).forEach(hook => {
            const regex = new RegExp(hook, 'i');
            if (regex.test(caption)) {
                score += 6;
                hooksBoost += 6;
                matchedHooks.push(hook);
            } else {
                recommendations.push({
                    type: 'hook',
                    text: `Start your post with an engaging hook like "${hook.toUpperCase()}".`,
                    tip: 'Proven hook style to capture reader attention.',
                    potentialBoost: 6
                });
            }
        });

        // 3. Match Viral Hashtags
        let tagsBoost = 0;
        (trendsData.viralHashtags || []).forEach(item => {
            const tagName = typeof item === 'string' ? item : (item.tag || '');
            const cleanTag = tagName.replace('#', '');
            const regex = new RegExp(`#${cleanTag}\\b`, 'i');
            if (regex.test(hashtags)) {
                score += 4;
                tagsBoost += 4;
                matchedHashtags.push(tagName);
            } else {
                recommendations.push({
                    type: 'hashtag',
                    text: `Include the viral hashtag "${tagName}" to increase indexability.`,
                    tip: `Currently seeing elevated algorithm distribution with reach of ${typeof item === 'object' ? item.reach.toLocaleString() : '10,000+'}.`,
                    potentialBoost: 4
                });
            }
        });

        // 4. Match Visual Style Quality
        let visualBoost = 0;
        if (style.toLowerCase().includes('photo') || style.toLowerCase().includes('real') || style.toLowerCase().includes('dynamic')) {
            score += 5; // Photographic assets convert better
            visualBoost += 5;
        }

        // Audits
        const audits = [];
        
        // Hashtag Density Audit
        const hashtagList = hashtags.split(/\s+/).filter(t => t.startsWith('#'));
        const hashtagCount = hashtagList.length;
        if (hashtagCount > 12) {
            audits.push({
                type: 'warning',
                title: 'High Hashtag Density',
                description: `You used ${hashtagCount} hashtags. Using more than 10 tags can make your post look spammy and reduce reach.`
            });
        } else if (hashtagCount < 3) {
            audits.push({
                type: 'info',
                title: 'Low Discoverability',
                description: `You used only ${hashtagCount} hashtags. Add 3-5 niche tags to improve categorization.`
            });
        } else {
            audits.push({
                type: 'success',
                title: 'Optimal Hashtags',
                description: `Great! ${hashtagCount} hashtags is the sweet spot for search indexation.`
            });
        }

        // Emoji Density Audit
        const emojiRegex = /[\uD800-\uDFFF\u2600-\u27BF]/g;
        const emojiCount = (caption.match(emojiRegex) || []).length;
        if (emojiCount > 8) {
            audits.push({
                type: 'warning',
                title: 'High Emoji Density',
                description: `You used ${emojiCount} emojis. Over-using emojis can distract readers and lower read times.`
            });
        } else if (emojiCount === 0) {
            audits.push({
                type: 'info',
                title: 'Visual Enhancements',
                description: 'Add 1-2 relevant emojis to your hooks to increase eye CTR by up to 15%.'
            });
        } else {
            audits.push({
                type: 'success',
                title: 'Optimal Emojis',
                description: `Ideal emoji density (${emojiCount} used) for high visual engagement.`
            });
        }

        // Readability Formatting Audit
        if (caption.length > 150 && !caption.includes('\n')) {
            audits.push({
                type: 'warning',
                title: 'Formatting Alert',
                description: 'Your caption is long but contains no paragraph breaks. Split it into 2-3 short lines to make it skimmable.'
            });
        } else {
            audits.push({
                type: 'success',
                title: 'Good Readability',
                description: 'Text formatting has clear visual spacing and readability.'
            });
        }

        // Clamp score between 10 and 99
        const finalScore = Math.min(Math.max(score, 10), 99);
        const reach = Math.floor((finalScore / 100) * 120000) + 15000;
        const engRate = (finalScore / 9.8).toFixed(1);

        // Predict Targeted Audience & Optimal Posting Time
        let targetAudience = 'General Social Media Users';
        let optimalTime = 'Weekdays, 12:00 PM';
        
        const textContext = `${caption} ${hashtags} ${style}`.toLowerCase();

        // Determine Targeted Audience
        if (industryVal.includes('fit') || industryVal.includes('gym') || industryVal.includes('health') || industryVal.includes('wellness') || industryVal.includes('workout')) {
            targetAudience = 'Fitness & Health Enthusiasts';
            optimalTime = 'Mondays & Wednesdays, 6:30 PM';
        } else if (industryVal.includes('tech') || industryVal.includes('ai') || industryVal.includes('software') || industryVal.includes('developer') || industryVal.includes('code')) {
            targetAudience = 'Developers & Tech Startups';
            optimalTime = 'Tuesdays & Thursdays, 11:30 AM';
        } else if (industryVal.includes('fashion') || industryVal.includes('style') || industryVal.includes('lifestyle') || industryVal.includes('beauty')) {
            targetAudience = 'Gen-Z & Lifestyle Consumers';
            optimalTime = 'Fridays & Saturdays, 5:00 PM';
        } else if (industryVal.includes('business') || industryVal.includes('marketing') || industryVal.includes('startup') || industryVal.includes('sales')) {
            targetAudience = 'B2B Professionals & Managers';
            optimalTime = 'Wednesdays & Thursdays, 10:00 AM';
        } else {
            // Fallback: check text context with fitness prioritized first to avoid cross-niche pollution
            if (textContext.includes('fit') || textContext.includes('workout') || textContext.includes('gym') || textContext.includes('health') || textContext.includes('wellness')) {
                targetAudience = 'Fitness & Health Enthusiasts';
                optimalTime = 'Mondays & Wednesdays, 6:30 PM';
            } else if (textContext.includes('tech') || textContext.includes('ai') || textContext.includes('agent') || textContext.includes('software') || textContext.includes('developer') || textContext.includes('code')) {
                targetAudience = 'Developers & Tech Startups';
                optimalTime = 'Tuesdays & Thursdays, 11:30 AM';
            } else if (textContext.includes('fashion') || textContext.includes('style') || textContext.includes('lifestyle') || textContext.includes('beauty')) {
                targetAudience = 'Gen-Z & Lifestyle Consumers';
                optimalTime = 'Fridays & Saturdays, 5:00 PM';
            } else if (textContext.includes('business') || textContext.includes('marketing') || textContext.includes('startup') || textContext.includes('sales')) {
                targetAudience = 'B2B Professionals & Managers';
                optimalTime = 'Wednesdays & Thursdays, 10:00 AM';
            }
        }

        // Sort recommendations by potential boost descending
        recommendations.sort((a, b) => b.potentialBoost - a.potentialBoost);

        // Save the prediction dynamically to MongoDB so dashboard analytics update in real-time
        try {
            const newPrediction = new Prediction({
                user_id: req.user._id,
                caption: caption,
                hashtags: hashtags,
                content_type: 'Post',
                posting_time: optimalTime,
                industry: category,
                virality_score: finalScore,
                reach: reach,
                likes: Math.floor(reach * 0.04),
                comments: Math.floor(reach * 0.005),
                shares: Math.floor(reach * 0.002),
                saves: Math.floor(reach * 0.01),
                engagement_rate: parseFloat(engRate),
                performance_category: finalScore >= 80 ? 'Excellent' : (finalScore >= 60 ? 'Good' : 'Average')
            });
            await newPrediction.save();
        } catch (saveError) {
            console.error('Error saving dynamic prediction record:', saveError.message);
        }

        res.json({
            success: true,
            score: finalScore,
            reach,
            engagementRate: engRate,
            targetAudience,
            optimalTime,
            matchedTrends,
            matchedHashtags,
            matchedHooks,
            audits,
            breakdown: {
                base: 55,
                keywordsBoost,
                hooksBoost,
                tagsBoost,
                visualBoost
            },
            recommendations: recommendations.slice(0, 3) // Top 3 recommendations
        });

    } catch (error) {
        console.error('Error analyzing campaign:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/predict/upload-trends', (req, res) => {
    try {
        const { trendsJson } = req.body;
        
        const lines = (trendsJson || '').split('\n');
        const parsedHashtags = [];
        lines.forEach(line => {
            const match = line.match(/(#\w+)\D*(\d[\d,]*)/);
            if (match) {
                const tag = match[1].trim();
                const reach = parseInt(match[2].replace(/,/g, ''), 10) || 10000;
                parsedHashtags.push({ tag, reach });
            }
        });
        
        if (parsedHashtags.length === 0) {
            return res.status(400).json({ success: false, error: 'No valid hashtags and reach values found. Format should be "#hashtag: reach".' });
        }

        const outputPath = path.resolve(__dirname, '../../data/trends.json');
        let currentTrends = { trends: [], viralHashtags: [], hooks: [] };
        if (fs.existsSync(outputPath)) {
            try {
                currentTrends = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
            } catch (e) {}
        }
        currentTrends.viralHashtags = parsedHashtags;
        fs.writeFileSync(outputPath, JSON.stringify(currentTrends, null, 2), 'utf8');
        
        res.json({ success: true, message: `Successfully updated RAG database with ${parsedHashtags.length} hashtags and their reach!` });
    } catch (error) {
        console.error('Error saving uploaded trends:', error.message);
        res.status(400).json({ success: false, error: 'Write error or invalid formatting.' });
    }
});

// Caption Generator
router.get('/caption', (req, res) => {
    res.render('caption', { activePage: 'caption', user: req.user, generatedCaption: null });
});

router.post('/caption', async (req, res) => {
    const { topic, industry, tone } = req.body;
    const caption = await generateCaption(topic, industry, tone);
    res.render('caption', { 
        activePage: 'caption', 
        user: req.user,
        generatedCaption: caption,
        inputData: req.body
    });
});

router.post('/caption/save', async (req, res) => {
    try {
        const { caption, topic, industry } = req.body;
        const newItem = new SavedItem({
            user_id: req.user._id,
            type: 'caption',
            content: caption,
            title: topic || 'Saved Caption',
            metadata: { industry }
        });
        await newItem.save();
        res.json({ success: true, item: newItem });
    } catch (error) {
        console.error('Error saving caption:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Hashtag Generator
router.get('/hashtag', (req, res) => {
    res.render('hashtag', { activePage: 'hashtag', user: req.user, generatedHashtags: null });
});

router.post('/hashtag', async (req, res) => {
    const { topic, industry, strategy } = req.body;
    const tags = await generateHashtags(topic, industry, strategy);
    res.render('hashtag', {
        activePage: 'hashtag',
        user: req.user,
        generatedHashtags: tags,
        inputData: req.body
    });
});

router.post('/hashtag/save', async (req, res) => {
    try {
        const { hashtags, topic, industry } = req.body;
        const newItem = new SavedItem({
            user_id: req.user._id,
            type: 'hashtag',
            content: hashtags,
            title: topic || 'Saved Hashtags',
            metadata: { industry }
        });
        await newItem.save();
        res.json({ success: true, item: newItem });
    } catch (error) {
        console.error('Error saving hashtags:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Visual Content Generator
router.get('/image', (req, res) => {
    res.render('image', { activePage: 'image', user: req.user, generatedImage: null });
});

router.post('/image', async (req, res) => {
    try {
        const { topic, industry, style } = req.body;
        const imageBase64 = await generateImage(topic, industry, style);
        
        if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
            return res.json({ success: true, image: imageBase64 });
        }
        
        res.render('image', { 
            activePage: 'image', 
            user: req.user,
            generatedImage: imageBase64,
            inputData: req.body
        });
    } catch (error) {
        console.error('Error generating image:', error.message);
        if (req.xhr || (req.headers.accept && req.headers.accept.indexOf('json') > -1)) {
            return res.status(500).json({ success: false, error: error.message });
        }
        res.status(500).send('Server Error: ' + error.message);
    }
});

router.post('/image/save', async (req, res) => {
    try {
        const { image, topic, style, industry } = req.body;
        const newItem = new SavedItem({
            user_id: req.user._id,
            type: 'image',
            content: image,
            title: topic || 'Saved Image',
            metadata: { style, industry }
        });
        await newItem.save();
        res.json({ success: true, item: newItem });
    } catch (error) {
        console.error('Error saving image:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});





// Delete Saved Item
router.post('/saved-item/delete', async (req, res) => {
    try {
        const { id } = req.body;
        await SavedItem.findOneAndDelete({ _id: id, user_id: req.user._id });
        res.json({ success: true });
    } catch (error) {
        console.error('Error deleting saved item:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Marketing Coach Chatbot Message API
router.post('/chatbot/message', async (req, res) => {
    const { message } = req.body;
    const axios = require('axios');
    
    const trendsData = getTrendsData();
    const inputHashtags = (message.match(/#\w+/g) || []);
    
    // RAG Context from existing trends database
    const hashtagsContext = (trendsData.viralHashtags || []).map(item => {
        const tagName = typeof item === 'string' ? item : (item.tag || '');
        const tagReach = typeof item === 'object' ? item.reach : 10000;
        return `${tagName} (Reach: ${tagReach.toLocaleString()} views)`;
    }).join(', ');
    const keywordsContext = (trendsData.trends || []).map(t => `${t.keyword} (+${t.boost}% boost, Reason: ${t.reason})`).join('; ');
    const hooksContext = (trendsData.hooks || []).join(', ');

    const ragContext = `[RAG Trend Database - Active Hashtags and their Reach: ${hashtagsContext}. Trending Keywords: ${keywordsContext}. Viral Hooks: ${hooksContext}]`;

    // Dynamic System Prompts based on input
    let systemPrompt = `You are "ViralMind AI", a professional social media marketing coach and content generation assistant.
You have access to the following current RAG Trend Database to answer questions about trending topics, hooks, and hashtag reach:
${ragContext}

Core capabilities:
1. Marketing Coaching: Provide actionable growth coaching, target audience strategy, and optimal scheduling advice. Keep conversational replies concise (under 120 words).
2. Caption Generation: If the user asks you to write or generate a caption, compose a highly engaging post caption using viral hooks and relevant emojis.
3. Image Suggestions: If the user asks for visual ideas or an image prompt, suggest a premium visual concept and provide a detailed, high-quality prompt that they can copy and paste into an AI image generator (describing style, composition, lighting, and details).`;

    if (inputHashtags.length > 0) {
        systemPrompt = `You are a social media marketing and trend analysis expert.
The user has provided the following hashtags in their message: ${inputHashtags.join(', ')}

Tasks:
1. Estimate the current expected reach (monthly view volume) for each hashtag based on current social media trends and AI knowledge.
2. Formulate a friendly explanation of the reach of these hashtags.
3. Output the reach list in a copy-pasteable code block, where each line is formatted exactly as:
#hashtag: reach (e.g. #tech: 125000)

Format your response exactly as follows:
[A friendly analysis of the hashtags, followed by a list showing the estimated reach of each tag in bullet points.]

Copy the hashtags reach list below and paste it in the Update RAG section of the Virality Predictor:
\`\`\`text
#hashtag1: 125000
#hashtag2: 95000
\`\`\``;
    }

    // Offline Rule-based Fallback logic
    const getFallbackReply = (msgText) => {
        const msg = (msgText || '').toLowerCase();
        
        if (inputHashtags.length > 0) {
            // Generate simulated reach for offline mode
            const reportLines = inputHashtags.map(tag => {
                const cleanTag = tag.toLowerCase();
                let hash = 0;
                for (let i = 0; i < cleanTag.length; i++) {
                    hash = cleanTag.charCodeAt(i) + ((hash << 5) - hash);
                }
                const simReach = Math.abs(hash % 290000) + 10000;
                return { tag, reach: simReach };
            });
            
            const bulletPoints = reportLines.map(item => `- **${item.tag}**: ${item.reach.toLocaleString()} views expected reach`).join('\n');
            const textLines = reportLines.map(item => `${item.tag}: ${item.reach}`).join('\n');
            
            return `I have analyzed the expected reach for the hashtags you entered (offline estimation):

${bulletPoints}

Copy the hashtags reach list below and paste it in the Update RAG section of the Virality Predictor:
\`\`\`text
${textLines}
\`\`\``;
        }

        let reply = "I'm not sure how to answer that, but as your marketing coach, I recommend focusing on strong hook sentences, posting during peak hours (like 12 PM or 6 PM), and using clear calls-to-action!";
        if (msg.includes('trending hashtags') || msg.includes('hashtag reach') || msg.includes('hashtags reach') || msg.includes('reach of') || msg.includes('trending tags')) {
            const list = (trendsData.viralHashtags || []).map(item => {
                const tagName = typeof item === 'string' ? item : (item.tag || '');
                const tagReach = typeof item === 'object' ? item.reach : 10000;
                return `- **${tagName}**: ${tagReach.toLocaleString()} views expected reach`;
            }).join('\n');
            reply = `Here are the recent trending hashtags and their expected reach from our trend database:\n\n${list}\n\nYou can use these hashtags in your posts to boost your virality score!`;
        } else if (msg.includes('hello') || msg.includes('hi') || msg.includes('hey')) {
            reply = "Hello! I'm your marketing coach. How can I help you grow your audience today?";
        } else if (msg.includes('caption') || msg.includes('write a post')) {
            reply = `Sure! Here is an engaging marketing caption concept:

🚀 **THE SECRET TO HYPER-GROWTH IN 2026** 🚀

Stop spending hours manually writing content. The future belongs to automated AI workflows that execute in seconds. ⚡

Here's exactly how top creators are scaling:
1️⃣ Define structured prompts with custom context databases.
2️⃣ Chain multi-step workflows.
3️⃣ Let AI handle research, drafting, and prediction.

What's holding you back from using AI tools? Let me know below! 👇

#aimarketing #socialgrowth #contentcreators #automation`;
        } else if (msg.includes('image') || msg.includes('prompt') || msg.includes('visual') || msg.includes('photo')) {
            reply = `I recommend a high-fidelity visual concept with strong contrast:

**Visual Concept:** A sleek futuristic workspace featuring a clean metallic desk, a high-end laptop showing illuminated code lines, and holographic network visualizations emerging from the screen, set in a cozy dark cyberpunk study with neon purple/blue accent lighting.

**AI Image Prompt:**
\`\`\`text
Cinematic shot, cozy cyberpunk study, high-end laptop with glowing code, neon purple and holographic blue light trails, metallic desk, shallow depth of field, detailed textures, 8k resolution, photorealistic, premium lighting --ar 16:9
\`\`\``;
        } else if (msg.includes('hook') || msg.includes('headline')) {
            reply = "A great hook is critical! Try starting with a common mistake ('Stop doing X...'), a question ('Did you know...?'), or a shocking stat ('90% of creators fail because...').";
        } else if (msg.includes('hashtag') || msg.includes('tags')) {
            reply = "For hashtags, use a mix of 3 high-volume tags (1M+ posts), 5 medium niche tags (100k-500k posts), and 2 brand-specific tags. Avoid generic tags like #explorepage.";
        } else if (msg.includes('best time') || msg.includes('when to post') || msg.includes('schedule')) {
            reply = "Generally, the best times to post are 11 AM - 1 PM (lunch hours) and 5 PM - 7 PM (after-work hours) in your target audience's timezone. Tuesdays and Thursdays tend to get the highest engagement.";
        } else if (msg.includes('instagram') || msg.includes('reels')) {
            reply = "Instagram Reels are highly favored by the algorithm right now. Focus on high-quality vertical video (9:16), trending audio tracks, and keeping the video duration under 15 seconds for maximum replay rate.";
        } else if (msg.includes('viral') || msg.includes('virality')) {
            reply = "Virality comes down to watch time and shares. Build curiosity in the first 3 seconds, keep the editing fast-paced, and end with a prompt that makes viewers want to share or save the post.";
        }
        return reply;
    };

    // 1. Attempt Google Gemini connection first
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey && geminiKey.trim()) {
        try {
            console.log('Chatbot querying Google Gemini model...');
            const response = await axios.post(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
                {
                    contents: [
                        {
                            role: 'user',
                            parts: [
                                {
                                    text: `${systemPrompt}\n\nUser Message: "${message}"`
                                }
                            ]
                        }
                    ],
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 600
                    }
                },
                {
                    headers: { 'Content-Type': 'application/json' },
                    timeout: 15000 // 15s timeout
                }
            );
            if (response.data && response.data.candidates && response.data.candidates[0] && response.data.candidates[0].content && response.data.candidates[0].content.parts[0]) {
                const aiReply = response.data.candidates[0].content.parts[0].text.trim();
                console.log('Successfully received chatbot response from Gemini!');
                return res.json({ reply: aiReply });
            }
        } catch (error) {
            console.error('Chatbot Gemini API Error:', error.message);
            // Fallback to OpenAI
        }
    }

    // 2. Attempt OpenAI GPT connection second
    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey && openaiKey.trim()) {
        try {
            console.log('Chatbot querying OpenAI GPT model with reach estimator config...');
            const response = await axios.post(
                'https://api.openai.com/v1/chat/completions',
                {
                    model: 'gpt-4o-mini',
                    messages: [
                        {
                            role: 'system',
                            content: systemPrompt
                        },
                        {
                            role: 'user',
                            content: message
                        }
                    ],
                    max_tokens: 500, // Increase max tokens to accommodate JSON output
                    temperature: 0.7
                },
                {
                    headers: {
                        'Authorization': `Bearer ${openaiKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000 // 15s timeout
                }
            );
            if (response.data && response.data.choices && response.data.choices[0] && response.data.choices[0].message) {
                let aiReply = response.data.choices[0].message.content.trim();
                console.log('Successfully received chatbot response from OpenAI!');
                return res.json({ reply: aiReply });
            }
        } catch (error) {
            console.error('Chatbot OpenAI API Error:', error.message);
            // Fallback to Hugging Face
        }
    }

    // 2. Attempt AI Generation via Hugging Face Router
    const hfKey = process.env.HUGGINGFACE_API_KEY;
    if (hfKey && hfKey.trim()) {
        try {
            console.log('Chatbot querying HF Router with Llama-3.1-8B-Instruct...');
            const response = await axios.post(
                'https://router.huggingface.co/v1/chat/completions',
                {
                    model: 'meta-llama/Llama-3.1-8B-Instruct',
                    messages: [
                        { role: 'system', content: systemPrompt },
                        { role: 'user', content: message }
                    ],
                    max_tokens: 500,
                    temperature: 0.7
                },
                {
                    headers: {
                        'Authorization': `Bearer ${hfKey}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 15000 // 15s timeout
                }
            );
            if (response.data && response.data.choices && response.data.choices[0] && response.data.choices[0].message) {
                let aiReply = response.data.choices[0].message.content.trim();
                console.log('Successfully received chatbot response from Hugging Face Router!');
                return res.json({ reply: aiReply });
            }
        } catch (error) {
            console.error('Chatbot Hugging Face API Error:', error.message);
            // Fallback to Offline Rules
        }
    }

    // 3. Default Fallback
    res.json({ reply: getFallbackReply(message) });
});

router.get('/chatbot', (req, res) => {
    res.render('chatbot', { activePage: 'chatbot', user: req.user });
});

router.get('/trends', (req, res) => {
    res.render('trends', { activePage: 'trends', user: req.user });
});

module.exports = router;
