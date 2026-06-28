const axios = require('axios');

const generateImage = async (topic, industry, style) => {
    const prompt = `High quality social media post, ${style} style, about ${topic} in the ${industry} industry, highly detailed, visually stunning, modern design, professional`;
    const model = 'stabilityai/stable-diffusion-xl-base-1.0';
    
    try {
        console.log(`Sending image generation request to Hugging Face model: ${model}...`);
        const response = await axios.post(
            `https://api-inference.huggingface.co/models/${model}`,
            { inputs: prompt },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                responseType: 'arraybuffer',
                timeout: 30000 // 30 seconds timeout
            }
        );
        
        // Check for JSON error returned as a buffer
        const contentType = response.headers['content-type'];
        if (contentType && contentType.includes('application/json')) {
            const jsonText = Buffer.from(response.data).toString('utf8');
            console.error(`HF model ${model} returned JSON error:`, jsonText);
            throw new Error('HF returned JSON instead of binary image data');
        }

        const base64Image = Buffer.from(response.data, 'binary').toString('base64');
        console.log(`Successfully generated image using Hugging Face model: ${model}!`);
        return `data:image/jpeg;base64,${base64Image}`;
    } catch (error) {
        console.error(`Error querying HF model ${model}:`, error.message);
        
        // Dynamic instant generation fallback via Pollinations AI
        try {
            // Clean up the prompt to keep it short and avoid 404 from Pollinations AI due to length or characters
            const cleanedTopic = (topic || '')
                .replace(/[\r\n]+/g, ' ')      // replace newlines with spaces
                .replace(/\*\*+/g, '')         // remove markdown bold asterisks
                .replace(/[*#`_\[\]()]/g, '')  // remove other markdown symbols
                .replace(/\s+/g, ' ')          // collapse multiple spaces
                .trim();
            
            const shortTopic = cleanedTopic.length > 200 
                ? cleanedTopic.substring(0, 197) + '...' 
                : cleanedTopic;

            const formattedPrompt = `${style || 'Photorealistic 3d render'} of ${shortTopic} in ${industry || 'general'} theme, high resolution, detailed`;
            const pollUrl = `https://image.pollinations.ai/p/${encodeURIComponent(formattedPrompt)}?width=800&height=600&nologo=true`;
            console.log(`Hugging Face failed. Attempting instant generation fallback via Pollinations AI: ${pollUrl}`);
            
            const pollResponse = await axios.get(pollUrl, { responseType: 'arraybuffer', timeout: 15000 });
            const base64Image = Buffer.from(pollResponse.data, 'binary').toString('base64');
            console.log('Successfully generated instant image via Pollinations AI!');
            return `data:image/jpeg;base64,${base64Image}`;
        } catch (pollError) {
            console.error('Pollinations AI generation failed:', pollError.message);
            throw new Error(`AI Image generation failed: ${pollError.message}`);
        }
    }
};

module.exports = { generateImage };
