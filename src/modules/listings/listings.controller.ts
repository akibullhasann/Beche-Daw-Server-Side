import type { Request, Response } from "express";
import type { ListingDocument } from "./listings.model.ts";
import { loadListings } from "./listings.service.ts";



const getListings = async(req: Request, res:Response) =>{
    const listings = await loadListings();
    res.send({data: listings})
}


export default {
    getListings
}