import client from "./client";

const getProducts = async () => {
    try {
        const response = await client.products().get({
            queryArgs: {
                priceCurrency: 'USD',
                priceCountry: 'US',
                localeProjection: 'en-US',
                limit: 10
            },
        }).execute();

        if (response.body && response.body.results) {
            console.log('Products fetched:', response.body.count);
            return response.body.results;
        } else {
            console.error('Unexpected response structure:', response.body);
            return [];
        }
    } catch (error) {
        console.error("Error fetching products:", error);
        throw error;
    }
};

export { getProducts };
