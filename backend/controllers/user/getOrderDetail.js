import orderModel from "../../models/orderModel.js";
import userModel from "../../models/userModel.js";

const getOrders = async (req, res) => {
    try {
        const { orderId } = req.query;
        const orderDetails = await orderModel
            .find({ _id: orderId })
            .populate({ path: "buyer", model: userModel, select: "name email phone" })
            .populate({
                path: "companyId",
                select: "companyName contactPersons serviceDeliveryAddresses billingAddress",
            })
            .populate({ path: "employeeId", select: "name _id userId email" })
            .populate({ path: "products.seller", model: userModel });

        res.status(200).send({
            success: true,
            orderDetails: orderDetails,
        });
    } catch (error) {
        console.error("Error in getting Order Details:", error);
        res.status(500).send("Error in getting order details");
    }
};

export default getOrders;
