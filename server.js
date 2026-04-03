/**
 * Messager — Real-Time Server (Node.js + Socket.io)
 * 
 * Handles:
 *  - Online/Offline presence
 *  - Typing indicators
 *  - Instant message relay
 *  - Delivered/Read status updates
 * 
 * Run: node server.js
 * Default port: 3000
 */

const { Server } = require("socket.io");

const PORT = process.env.PORT || 3000;

const io = new Server(PORT, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  pingInterval: 10000,
  pingTimeout: 5000,
});

// Map userId -> Set of socket IDs (user can have multiple tabs)
const onlineUsers = new Map();

// Map socketId -> userId
const socketUser = new Map();

console.log(`[Messager RT] Socket.io server listening on port ${PORT}`);

io.on("connection", (socket) => {
  console.log(`[+] Socket connected: ${socket.id}`);

  // ─── Register user ───
  socket.on("register", (data) => {
    const userId = parseInt(data.userId, 10);
    if (!userId) return;

    socketUser.set(socket.id, userId);

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);

    // Join personal room
    socket.join(`user_${userId}`);

    // Broadcast online status
    io.emit("presence", {
      userId: userId,
      online: true,
      timestamp: new Date().toISOString()
    });

    // Send current online list to the newly connected user
    const onlineList = [];
    for (const [uid, sockets] of onlineUsers.entries()) {
      if (sockets.size > 0) onlineList.push(uid);
    }
    socket.emit("online_list", { users: onlineList });

    console.log(`[register] User ${userId} registered (sockets: ${onlineUsers.get(userId).size})`);
  });

  // ─── New message notification ───
  // Client sends this after PHP API confirms message saved
  socket.on("new_message", (data) => {
    const { receiverId, message } = data;
    if (!receiverId || !message) return;

    // Relay to receiver's room
    io.to(`user_${receiverId}`).emit("incoming_message", {
      message: message,
      timestamp: new Date().toISOString()
    });

    // If receiver is online, also send delivered status back to sender
    if (onlineUsers.has(receiverId) && onlineUsers.get(receiverId).size > 0) {
      const senderId = socketUser.get(socket.id);
      if (senderId) {
        io.to(`user_${senderId}`).emit("message_delivered", {
          messageId: message.id,
          receiverId: receiverId
        });
      }
    }
  });

  // ─── Typing indicator ───
  socket.on("typing", (data) => {
    const { receiverId, isTyping } = data;
    const senderId = socketUser.get(socket.id);
    if (!receiverId || !senderId) return;

    io.to(`user_${receiverId}`).emit("typing_indicator", {
      userId: senderId,
      isTyping: !!isTyping
    });
  });

  // ─── Mark messages as read (real-time notification) ───
  socket.on("messages_read", (data) => {
    const { senderId, readByUserId } = data;
    if (!senderId || !readByUserId) return;

    io.to(`user_${senderId}`).emit("messages_read_ack", {
      readByUserId: readByUserId,
      timestamp: new Date().toISOString()
    });
  });

  // ─── Message deleted notification ───
  socket.on("message_deleted", (data) => {
    const { receiverId, messageId } = data;
    if (!receiverId || !messageId) return;

    io.to(`user_${receiverId}`).emit("message_removed", {
      messageId: messageId
    });
  });

  // ─── System Reset notification ───
  socket.on("system_reset", (data) => {
    // Broadcast reset event to ALL connected clients
    socket.broadcast.emit("system_reset", {
      message: "Kontak direset oleh admin"
    });
  });

  // ─── Disconnect ───
  socket.on("disconnect", (reason) => {
    const userId = socketUser.get(socket.id);
    socketUser.delete(socket.id);

    if (userId && onlineUsers.has(userId)) {
      onlineUsers.get(userId).delete(socket.id);
      if (onlineUsers.get(userId).size === 0) {
        onlineUsers.delete(userId);
        // Broadcast offline
        io.emit("presence", {
          userId: userId,
          online: false,
          timestamp: new Date().toISOString()
        });
        console.log(`[-] User ${userId} went offline`);
      }
    }
    console.log(`[-] Socket disconnected: ${socket.id} (${reason})`);
  });
});
