// stripe-webhook worker (index.js)
const stripe = require('stripe')(STRIPE_API_KEY); // Use environment variable

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    // Read the raw body of the request
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    // Verify the webhook signature asynchronously
    const event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      STRIPE_WEBHOOK_SECRET // Use environment variable
    );

    // Handle the checkout.session.completed event
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;

      // Extract customer email and order details
      const customerEmail = session.customer_details?.email;
      const orderId = session.id;
      const amountTotal = (session.amount_total / 100).toFixed(2); // Convert cents to dollars/pounds

      if (customerEmail) {
        // Send email using Resend
        await sendOrderConfirmationEmail(customerEmail, orderId, amountTotal);
      } else {
        console.log('No customer email found in session');
      }
    }

    return new Response('Webhook received', { status: 200 });
  } catch (err) {
    console.error('Webhook error:', err.message);
    return new Response(`Webhook error: ${err.message}`, { status: 400 });
  }
}

async function sendOrderConfirmationEmail(customerEmail, orderId, amountTotal) {
  const resendApiKey = RESEND_API_KEY; // Use environment variable
  const emailPayload = {
    from: 'info@paintguard.uk', // Your verified Resend sender email
    to: customerEmail,
    subject: 'Order Confirmation - PaintGuard',
    html: `
      <h1>Thank You for Your Order!</h1>
      <p>Dear Customer,</p>
      <p>Your order has been successfully received.</p>
      <p><strong>Order ID:</strong> ${orderId}</p>
      <p><strong>Total Amount:</strong> £${amountTotal}</p>
      <p>We will notify you once your order has been processed and shipped.</p>
      <p>Best regards,<br>PaintGuard Team</p>
    `,
  };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify(emailPayload),
    });

    if (!response.ok) {
      throw new Error(`Resend API error: ${response.statusText}`);
    }

    console.log(`Email sent to ${customerEmail}`);
  } catch (err) {
    console.error('Failed to send email:', err.message);
  }
}