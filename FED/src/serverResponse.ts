import type { Article } from "./article";

export interface ServerResponse {
    message: {
        category: string[];
        description: string;
        items: Article[];
        image: string;
        link: string;
        title: string;
    };
}
