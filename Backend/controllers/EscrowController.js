
const Project = require('../models/Project');
const Escrow = require('../models/Escrow'); 
const razorpay = require('../config/razorpay');
const crypto = require("crypto");

exports.initiateEscrowPayment = async (req, res) => {
  try {
    const { companyId, freelancerId, projectId, amount } = req.body;
    if (amount * 100 > 50000000) {
      return res.status(400).json({
        success: false,
        message: "Amount exceeds the maximum allowed limit of ₹5,00,000."
      });
    }

    const payment = await razorpay.orders.create({
      amount: amount * 100, 
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
    });

    const newEscrow = new Escrow({
      projectId,
      freelancerId,
      companyId,
      amount,
      status: "InProgress",
      transactionId: payment.id,
    });

    await newEscrow.save();

    res.status(200).json({
      success: true,
      paymentUrl: `https://checkout.razorpay.com/v1/checkout.js`,
      order: payment,
      key: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    console.error("Escrow initiation error:", err);
    res.status(500).json({ message: "Failed to initiate payment" });
  }
};





exports.markProjectAsInProgress = async (req, res) => {
  const { projectId } = req.body;

  try {
    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ message: "Project not found." });

    project.status = "inProgress"; 
    await project.save();

    res.status(200).json({ message: "Project marked as in progress." });
  } catch (err) {
    console.error("Update status error:", err);
    res.status(500).json({ message: "Failed to update project status." });
  }
};


exports.verifyPayment = async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Missing required fields" });
    }

    const hmac = crypto.createHmac("sha256", process.env.RAZORPAY_SECRET);
    hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
    const generatedSignature = hmac.digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Invalid signature" });
    }

    res.status(200).json({ success: true, message: "Payment verified" });
  } catch (error) {
    console.error("Payment verification error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error", error: error.message });
  }
};
