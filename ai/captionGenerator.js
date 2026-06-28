const axios = require('axios');

const generateCaption = async (topic, industry, tone) => {
    const prompt = `Write a highly engaging, ${tone} social media caption for the ${industry} industry about: ${topic}. Do not use generic question hooks (such as "Ready to transform...?" or "Have you ever wondered...?"). Write a direct, bold statement about the idea. Include emojis and a strong call to action.`;
    
    try {
        const response = await axios.post(
            'https://router.huggingface.co/v1/chat/completions',
            {
                model: 'meta-llama/Llama-3.1-8B-Instruct',
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 250,
                temperature: 0.7
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );
        
        let caption = response.data.choices[0].message.content.trim();
        return caption;
    } catch (error) {
        console.error('HF API Error:', error.message);
        return getOfflineFallbackCaption(topic, industry, tone);
    }
};

const parseTopicAndIndustry = (topic = '', industry = '') => {
    const text = `${topic} ${industry}`.toLowerCase();
    if (text.includes('fit') || text.includes('workout') || text.includes('gym') || text.includes('health') || text.includes('wellness') || text.includes('exercise') || text.includes('run') || text.includes('diet')) {
        return 'fitness';
    }
    if (text.includes('tech') || text.includes('ai') || text.includes('coding') || text.includes('software') || text.includes('developer') || text.includes('programming') || text.includes('app') || text.includes('system') || text.includes('workflow')) {
        return 'technology';
    }
    if (text.includes('fashion') || text.includes('style') || text.includes('wear') || text.includes('beauty') || text.includes('clothing') || text.includes('design')) {
        return 'fashion';
    }
    if (text.includes('business') || text.includes('startup') || text.includes('marketing') || text.includes('entrepreneur') || text.includes('finance') || text.includes('sales') || text.includes('money')) {
        return 'business';
    }
    return 'general';
};

const extractKeywords = (text) => {
    const cleanText = text.replace(/[*🚀💡🎯👔📚😂🔥#\n]/g, ' ').replace(/\s+/g, ' ').trim();
    
    // Extract product or project category
    let product = '';
    const launchMatch = cleanText.match(/(?:introducing|launching|our new|create a|built a|about|platform called|app called)\s+([a-zA-Z0-9\-\s]{3,40}?)(?:\s+that|\s+which|\s+helps|\.|\,|$)/i);
    if (launchMatch && launchMatch[1]) {
        product = launchMatch[1].trim();
    } else {
        // Look for terms
        const commonProducts = [
            'task management app', 'task manager', 'scheduling tool', 'fitness tracker', 
            'diet planner', 'budget tracker', 'marketing platform', 'ai assistant', 
            'coding tool', 'project management tool', 'collaboration platform'
        ];
        for (const p of commonProducts) {
            if (cleanText.toLowerCase().includes(p)) {
                product = p;
                break;
            }
        }
    }
    if (!product) {
        const words = cleanText.split(' ').slice(0, 4).join(' ');
        product = words || 'new project';
    }

    // Extract benefits
    const benefits = [];
    const benefitRegex = /(?:helps|help|designed to|allows you to|to|automate|collaborate|save|optimize|boost|improve|track|manage)\s+([a-zA-Z0-9\s\-]{5,35})(?:\,|\.|\band\b|;|$)/gi;
    let match;
    while ((match = benefitRegex.exec(cleanText)) !== null) {
        const benefit = match[1] ? match[1].trim() : '';
        if (benefit && benefit.length > 5 && !benefits.includes(benefit)) {
            benefits.push(benefit.toLowerCase());
        }
        if (benefits.length >= 3) break;
    }
    
    const defaultBenefits = [
        'automate tedious tasks',
        'supercharge daily productivity',
        'streamline communication flows'
    ];
    while (benefits.length < 3) {
        benefits.push(defaultBenefits[benefits.length]);
    }

    // Extract target audience
    let audience = '';
    const audienceMatch = cleanText.match(/(?:target audience|designed for|built for|for|teams like)\s+([a-zA-Z0-9\s\-]{3,40}?)(?:\.|\,|$)/i);
    if (audienceMatch && audienceMatch[1]) {
        audience = audienceMatch[1].trim();
    } else {
        if (cleanText.toLowerCase().includes('developer') || cleanText.toLowerCase().includes('engineer')) {
            audience = 'developers and creators';
        } else if (cleanText.toLowerCase().includes('startup') || cleanText.toLowerCase().includes('business')) {
            audience = 'startups and agile teams';
        } else if (cleanText.toLowerCase().includes('fitness') || cleanText.toLowerCase().includes('workout')) {
            audience = 'fitness enthusiasts';
        } else {
            audience = 'ambitious builders and professionals';
        }
    }

    return { product, benefits, audience };
};

const templates = {
    technology: {
        Viral: (p, b, a) => `🚀 **The Future of Tech is Here!**\n\nSay goodbye to inefficient workflows. We're introducing **${p}**, engineered specifically to empower **${a}**.\n\nHere is how we're changing the game:\n⚡️ **${b[0]}** — scale without friction.\n⚡️ **${b[1]}** — eliminate the bottlenecks.\n⚡️ **${b[2]}** — reclaim your precious time.\n\nStop working in the past. It's time to build at lightning speed. 💻\n\nDouble tap if you're ready to execute! 🎯`,
        
        Professional: (p, b, a) => `📈 **Optimizing the Modern Tech Stack**\n\nIn high-growth environments, efficiency isn't optional—it is the baseline for success. We are pleased to announce **${p}**, a specialized solution designed for **${a}**.\n\nKey operational benefits include:\n✔️ **${b[0].toUpperCase()}**: Standardize and speed up execution.\n✔️ **${b[1].toUpperCase()}**: Enable high-velocity performance.\n✔️ **${b[2].toUpperCase()}**: Leverage smart automation.\n\nAlign your team with industry-leading standards. Let's start building the future today. 👔`,
        
        Educational: (p, b, a) => `💡 **How to Scale Your Tech Workflows**\n\nMost teams lose up to 30% of their bandwidth to poorly optimized systems. Here is a breakdown of how **${p}** enables **${a}** to break free:\n\n1️⃣ **${b[0]}** — automate the low-value tasks.\n2️⃣ **${b[1]}** — focus energy where it matters most.\n3️⃣ **${b[2]}** — design clean, predictable paths.\n\nSmart architectures always beat sheer effort. Want to learn more? Check out the link in our bio! 📚`,
        
        Funny: (p, b, a) => `🤖 **Breaking News: Manual workflows are officially out.**\n\nIf you're still copy-pasting data or managing tasks in 15 different spreadsheets, we need to talk. \n\nIntroducing **${p}** for **${a}**. Designed for those who want to:\n👉 **${b[0]}** (so you can finally take a lunch break)\n👉 **${b[1]}** (without getting lost in endless chat threads)\n👉 **${b[2]}** (and look like a genius to your manager)\n\nLet the robots do the boring stuff. Your sanity will thank you. 😂`
    },
    fitness: {
        Viral: (p, b, a) => `🔥 **No More Excuses—Level Up Today!**\n\nReady to transform your routine? Say hello to **${p}**, built for **${a}** who want real results.\n\nHere is the game plan:\n💪 **${b[0]}** — crush your benchmarks.\n⚡️ **${b[1]}** — fuel your momentum.\n🎯 **${b[2]}** — optimize every session.\n\nThe only bad workout is the one that didn't happen. Let's make it count! 🎯`,
        
        Professional: (p, b, a) => `🌱 **A Strategic Approach to Wellness & Performance**\n\nConsistency and structure are the pillars of long-term health. We are introducing **${p}**, developed to support **${a}** in achieving peak physical and mental states.\n\nKey features include:\n✔️ **${b[0].toUpperCase()}**: Maintain structured progression.\n✔️ **${b[1].toUpperCase()}**: Optimize daily recovery and output.\n✔️ **${b[2].toUpperCase()}**: Leverage science-backed routines.\n\nInvest in your health with precision. Contact us to learn more. 👔`,
        
        Educational: (p, b, a) => `📚 **The Science of Consistent Progress**\n\nTo achieve sustainable results, you need a system, not just motivation. Here is how **${p}** helps **${a}** stay on track:\n\n1️⃣ **${b[0]}** — build atomic habits.\n2️⃣ **${b[1]}** — measure what matters.\n3️⃣ **${b[2]}** — remove friction from your schedule.\n\nSmall daily wins compound into massive transformations. Start your journey today! 💡`,
        
        Funny: (p, b, a) => `🏋️‍♂️ **We promise this won't make you do burpees.**\n\nUnless you're into that sort of thing. Introducing **${p}** for **${a}**. \n\nGet ready to:\n👉 **${b[0]}** (even on Mondays)\n👉 **${b[1]}** (without the post-workout existential dread)\n👉 **${b[2]}** (so you can show off on social media)\n\nLess thinking, more lifting. Let's get to work! 😂`
    },
    fashion: {
        Viral: (p, b, a) => `✨ **Step Into Your Signature Style**\n\nYour wardrobe is your visual calling card. Introducing **${p}**—the ultimate style companion for **${a}**.\n\nElevate your aesthetic:\n🔥 **${b[0]}** — turn heads effortlessly.\n💎 **${b[1]}** — curated designs just for you.\n⚡️ **${b[2]}** — redefine your everyday look.\n\nStyle is a way to say who you are without having to speak. Claim yours today! 🛍️`,
        
        Professional: (p, b, a) => `👔 **Premium Aesthetics Meet Functional Design**\n\nPresenting **${p}**, a curated collection tailored for **${a}** who demand excellence in both quality and presentation.\n\nOur focus points:\n✔️ **${b[0].toUpperCase()}**: Crafted with premium materials.\n✔️ **${b[1].toUpperCase()}**: Clean, classic lines.\n✔️ **${b[2].toUpperCase()}**: Versatile for any environment.\n\nRedefine professional elegance. View the lookbook today. 📈`,
        
        Educational: (p, b, a) => `💡 **3 Rules for Building a Timeless Wardrobe**\n\nQuality over quantity is the foundation of style. Here is how **${p}** helps **${a}** build a smarter wardrobe:\n\n1️⃣ **${b[0]}** — focus on versatile essentials.\n2️⃣ **${b[1]}** — invest in high-quality craftsmanship.\n3️⃣ **${b[2]}** — coordinate colors with confidence.\n\nSimplify your choices, elevate your confidence. Explore the guide in our bio! 📚`,
        
        Funny: (p, b, a) => `😎 **Because wearing sweatpants to Zoom calls has its limits.**\n\nWe've all been there. Time to upgrade with **${p}**, made specifically for **${a}**.\n\nDesigned to:\n👉 **${b[0]}** (and look like you tried)\n👉 **${b[1]}** (with maximum comfort)\n👉 **${b[2]}** (no degree in fashion required)\n\nLook good, feel good. Sweats are still cool, but these are cooler. 😉`
    },
    business: {
        Viral: (p, b, a) => `🚀 **Stop Trading Time for Money!**\n\nIf you want to scale, you need to automate. Introducing **${p}**, the growth engine built for **${a}**.\n\nUnlock your potential:\n⚡️ **${b[0]}** — unlock exponential growth.\n⚡️ **${b[1]}** — collaborate with zero friction.\n⚡️ **${b[2]}** — protect your bottom line.\n\nWinner takes all in this market. Let's make sure you're winning. 📈`,
        
        Professional: (p, b, a) => `💼 **Driving Value & Strategic Alignment**\n\nSustainable growth requires reliable infrastructure. We are proud to present **${p}**, designed to optimize operations for **${a}**.\n\nKey deliverables include:\n✔️ **${b[0].toUpperCase()}**: Maximize resource utilization.\n✔️ **${b[1].toUpperCase()}**: Scale operations smoothly.\n✔️ **${b[2].toUpperCase()}**: Enhance team performance.\n\nDeliver high-impact value where it counts. Connect with our team for a demo. 👔`,
        
        Educational: (p, b, a) => `📚 **How High-Performing Organizations Scale**\n\nSystemization is the difference between a job and a business. Here is how **${p}** supports **${a}** in building leverage:\n\n1️⃣ **${b[0]}** — delegate to smart systems.\n2️⃣ **${b[1]}** — align cross-functional teams.\n3️⃣ **${b[2]}** — focus on high-impact objectives.\n\nBuild systems that run without you. Read the full case study on our blog! 💡`,
        
        Funny: (p, b, a) => `🤝 **Another meeting that could have been an email? Let's fix that.**\n\nIntroducing **${p}** for **${a}**. Because life is too short for pointless status updates.\n\nHelp your team:\n👉 **${b[0]}** (and skip the boring manual entry)\n👉 **${b[1]}** (without matching shirts)\n👉 **${b[2]}** (more time for productive work, or cat videos)\n\nWork smarter, stress less. We won't tell anyone you finished early. 😂`
    },
    general: {
        Viral: (p, b, a) => `🔥 **The Game-Changer You Have Been Waiting For!**\n\nIt's time to shake things up. Introducing **${p}**, crafted for **${a}** who refuse to settle.\n\nHere's what you're getting:\n⚡️ **${b[0]}** — unlock your potential.\n⚡️ **${b[1]}** — accelerate your progress.\n⚡️ **${b[2]}** — stay ahead of the curve.\n\nDon't wait for success—go build it. Double tap if you're in! 🎯`,
        
        Professional: (p, b, a) => `📈 **A New Standard for Excellence**\n\nWe are pleased to introduce **${p}**, a comprehensive solution designed to support **${a}** in achieving their goals.\n\nKey benefits:\n✔️ **${b[0].toUpperCase()}**: Ensure reliable results.\n✔️ **${b[1].toUpperCase()}**: Maximize your productivity.\n✔️ **${b[2].toUpperCase()}**: Leverage smart workflows.\n\nAchieve higher standards of performance. Learn more on our website. 👔`,
        
        Educational: (p, b, a) => `💡 **How to Optimize Your Daily Results**\n\nSmall changes in your daily routine can yield massive results. Here is how **${p}** helps **${a}** elevate their work:\n\n1️⃣ **${b[0]}** — build better habits.\n2️⃣ **${b[1]}** — track your progress visually.\n3️⃣ **${b[2]}** — design simple solutions.\n\nSuccess is built on systems, not luck. Start optimizing your approach today! 📚`,
        
        Funny: (p, b, a) => `🎉 **Introducing the thing you didn't know you needed.**\n\nSay hello to **${p}**, built for **${a}** who want to get things done without losing their minds.\n\nGet ready to:\n👉 **${b[0]}** (magically easy)\n👉 **${b[1]}** (zero stress)\n👉 **${b[2]}** (so you can relax)\n\nWork smart, live well. Check it out and thank us later! 😂`
    }
};

const getOfflineFallbackCaption = (topic = '', industry = '', tone = 'Viral') => {
    const theme = parseTopicAndIndustry(topic, industry);
    const { product, benefits, audience } = extractKeywords(topic);
    
    const selectedTone = ['Viral', 'Professional', 'Educational', 'Funny'].includes(tone) ? tone : 'Viral';
    const themeTemplates = templates[theme] || templates['general'];
    const templateFn = themeTemplates[selectedTone] || themeTemplates['Viral'];
    
    return templateFn(product, benefits, audience);
};

module.exports = { generateCaption };
