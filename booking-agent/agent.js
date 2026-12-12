import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
dotenv.config({ path: ".env" });
console.log('Hotel Reservation Aegent is running...');
const API_KEY = process.env.API_KEY;

// Initialize the client
const ai = new GoogleGenAI({ apiKey: API_KEY });


// Test AI

async function testAIInitialization(ai) {
  try {
    // Attempt a simple interaction
    const response = await ai.interactions.create({
      model: "gemini-4-hydrogen", 
      input: "Ping",
    });

    console.log("✅ Initialization successful! API response:", response.output_text);
  } catch (error) {
    console.error("❌ Initialization or API key error:");
    
    // Catch-all for troubleshooting common errors
    if (error.status === 403 || error.message.includes("API key")) {
      console.error("The API key is invalid, expired, or missing permissions.");
    } else if (error.status === 429) {
      console.error("The key is valid, but you hit a rate limit.");
    } else {
      console.error(error.message);
    }
  }
}

//testAIInitialization(ai);

// 1. Define Mock Database/API Functions
// In a real app, these would query your SQL/NoSQL database or an external CRS API.
const mockRooms = [
    { id: '101', type: 'Standard King', pricePerNight: 150, available: true },
    { id: '102', type: 'Deluxe Suite', pricePerNight: 300, available: true },
];

function checkAvailability(checkIn, checkOut) {
    console.log(`\n[System Tool] Checking availability from ${checkIn} to ${checkOut}...`);
    // Return available rooms
    return mockRooms.filter(room => room.available);
}

function createBooking(roomId, guestName, checkIn, checkOut) {
    console.log(`\n[System Tool] Creating booking for ${guestName} in Room ${roomId}...`);
    const room = mockRooms.find(r => r.id === roomId);
    if (!room) return { success: false, message: "Room not found." };
    
    // Calculate total price
    const nights = Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24));
    const totalPrice = room.pricePerNight * nights;

    return {
        success: true,
        bookingId: `BK-${Math.floor(1000 + Math.random() * 9000)}`,
        guestName,
        roomType: room.type,
        totalPrice,
        status: "Confirmed"
    };
}

// 2. Define Tool Declarations for Gemini
const checkAvailabilityTool = {
    name: 'checkAvailability',
    description: 'Checks for available hotel rooms based on check-in and check-out dates.',
    parameters: {
        type: Type.OBJECT,
        properties: {
            checkIn: { type: Type.STRING, description: 'Check-in date in YYYY-MM-DD format' },
            checkOut: { type: Type.STRING, description: 'Check-out date in YYYY-MM-DD format' }
        },
        required: ['checkIn', 'checkOut']
    }
};

const createBookingTool = {
    name: 'createBooking',
    description: 'Books a specific room for a guest.',
    parameters: {
        type: Type.OBJECT,
        properties: {
            roomId: { type: Type.STRING, description: 'The ID of the room to book' },
            guestName: { type: Type.STRING, description: 'Full name of the guest' },
            checkIn: { type: Type.STRING, description: 'Check-in date in YYYY-MM-DD format' },
            checkOut: { type: Type.STRING, description: 'Check-out date in YYYY-MM-DD format' }
        },
        required: ['roomId', 'guestName', 'checkIn', 'checkOut']
    }
};

// Map tool names to the actual JavaScript execution functions
const functions = {
    checkAvailability: (args) => checkAvailability(args.checkIn, args.checkOut),
    createBooking: (args) => createBooking(args.roomId, args.guestName, args.checkIn, args.checkOut)
};

// 3. Execution Loop Function
async function runBookingAgent(ai) {
    // Start a multi-turn chat session with system instructions and tools configured
    const chat = ai.chats.create({
        model: 'gemini-3.5-flash',
        config: {
            systemInstruction: 'You are a polite, efficient hotel reservation assistant. Help users find available rooms and book them. Always confirm details before finalizing a booking.',
            tools: [{ functionDeclarations: [checkAvailabilityTool, createBookingTool] }]
        }
    });

    // Simulated Conversation History
    const userPrompts = [
        "Hi, I need a room from 2026-12-15 to 2026-12-18.",
        "I'll take the Deluxe Suite, please. My name is Alex Smith. Let's go ahead and book it."
    ];

    for (const prompt of userPrompts) {
        console.log(`\nUser: ${prompt}`);
        let response = await chat.sendMessage({ message: prompt });

        // Handle Potential Function Calls (Loops if model requests multiple tool executions)
        while (response.functionCalls && response.functionCalls.length > 0) {
            const call = response.functionCalls[0];
            const toolFunction = functions[call.name];
            
            // Execute the local tool function
            const toolResult = toolFunction(call.args);

            // Send the function execution result back to the model
            response = await chat.sendMessage({
                message: [{
                    functionResponse: {
                        name: call.name,
                        response: { result: toolResult }
                    }
                }]
            });
        }

        // Print final text answer from the agent
        console.log(`Agent: ${response.text}`);
    }
}

runBookingAgent(ai).catch(console.error);