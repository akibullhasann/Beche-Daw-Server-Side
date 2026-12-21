import { listingsCollection, type ListingDocument } from "./listings.model.ts";


export const loadListings =  async():Promise<ListingDocument[]>=>{

    const cursor = listingsCollection.find();
    return cursor.toArray();
}