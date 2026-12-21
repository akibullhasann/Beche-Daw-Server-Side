import { paymentsCollection } from "./payments.model.ts";


const loadAllPayments = async()=>{
    const cursor = paymentsCollection.find();
    return await cursor.toArray();
}

export default {
    loadAllPayments
}