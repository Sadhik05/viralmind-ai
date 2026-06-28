const axios = require('axios');

const generateHashtags = async (topic, industry, strategy) => {
    const prompt = `Generate a list of 15 highly relevant, viral hashtags for a post about ${topic} in the ${industry} industry, optimizing for a ${strategy} strategy. Do not include generic hashtags like #viralpost, #trending, #foryou, #explorepage, #instagramgrowth. All hashtags must be strictly related to ${topic} and the ${industry} industry. Output only the hashtags separated by spaces, no other text.`;
    
    try {
        const response = await axios.post(
            'https://router.huggingface.co/v1/chat/completions',
            {
                model: 'meta-llama/Llama-3.1-8B-Instruct',
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 150,
                temperature: 0.6
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );
        
        let tags = response.data.choices[0].message.content.trim();
        tags = tags.replace(/[\n,]/g, ' ').replace(/\s+/g, ' ');
        return tags;
    } catch (error) {
        console.error('HF Hashtag API Error:', error.message);
        
        // Dynamic offline fallback generator (Strictly industry/topic-focused)
        const baseTags = {
            technology: ['tech', 'innovation', 'ai', 'coding', 'developer', 'future', 'software', 'gadgets', 'programming', 'webdev', 'datascience', 'cybersecurity'],
            fitness: ['fitness', 'workout', 'health', 'gym', 'motivation', 'exercise', 'fitlife', 'healthyhabits', 'bodybuilding', 'cardio', 'strength', 'wellness'],
            fashion: ['fashion', 'style', 'ootd', 'beauty', 'trends', 'shopping', 'wardrobe', 'streetwear', 'outfitinspiration', 'fashionblogger', 'instastyle'],
            business: ['business', 'entrepreneur', 'marketing', 'startup', 'growth', 'finance', 'success', 'mindset', 'leadership', 'smallbusiness', 'sales'],
            general: ['creators', 'socialmedia', 'postoftheday', 'popular', 'community']
        };

        const textToAnalyze = `${topic} ${industry}`.toLowerCase();
        
        let key = 'general';
        if (textToAnalyze.includes('fit') || textToAnalyze.includes('workout') || textToAnalyze.includes('gym') || textToAnalyze.includes('health') || textToAnalyze.includes('wellness') || textToAnalyze.includes('exercise') || textToAnalyze.includes('diet')) {
            key = 'fitness';
        } else if (textToAnalyze.includes('tech') || textToAnalyze.includes('ai') || textToAnalyze.includes('coding') || textToAnalyze.includes('software') || textToAnalyze.includes('developer') || textToAnalyze.includes('programming') || textToAnalyze.includes('app') || textToAnalyze.includes('system') || textToAnalyze.includes('workflow')) {
            key = 'technology';
        } else if (textToAnalyze.includes('fashion') || textToAnalyze.includes('style') || textToAnalyze.includes('wear') || textToAnalyze.includes('beauty') || textToAnalyze.includes('clothing')) {
            key = 'fashion';
        } else if (textToAnalyze.includes('business') || textToAnalyze.includes('startup') || textToAnalyze.includes('marketing') || textToAnalyze.includes('entrepreneur') || textToAnalyze.includes('finance') || textToAnalyze.includes('sales')) {
            key = 'business';
        } else {
            const indKey = (industry || 'general').toLowerCase();
            if (baseTags[indKey]) {
                key = indKey;
            }
        }

        let selectedTags = baseTags[key] || baseTags['general'];
        
        // Add topic as hashtag (cleaned to be alphanumeric)
        const topicTag = (topic || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        if (topicTag && topicTag.length > 2 && topicTag.length < 25) {
            selectedTags = [topicTag, ...selectedTags];
        }

        // Apply strategy constraints without adding generic hashtags
        if (strategy === 'niche') {
            selectedTags = selectedTags.map(t => `${t}tips`).slice(0, 12);
        } else {
            selectedTags = selectedTags.slice(0, 15);
        }

        // Ensure uniqueness
        const uniqueTags = [...new Set(selectedTags)];
        return uniqueTags.map(tag => `#${tag}`).join(' ');
    }
};

module.exports = { generateHashtags };
