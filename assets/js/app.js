(function () {
	'use strict';

	// ═══════ STATE ═══════
	var state = {
		me: (window.__MESSAGER_BOOT && window.__MESSAGER_BOOT.me) || null,
		peer: null,
		users: [],
		sinceId: 0,
		polling: false,
		pollTimer: null,
		userTimer: null,
		heartbeatTimer: null,
		chat: null,
		emojiPopup: null,
		socket: null,
		typingTimer: null,
		isTyping: false,
		onlineSet: new Set(),
		searchOpen: false,
		replyTo: null, // { id, sender_name, text } — active reply target
		messageCache: {} // id -> message data for reply/forward lookup
	};

	// ═══════ TAB BLINKING MANAGER ═══════
	var TabManager = (function () {
		var blinkInterval = null;
		var blinkCount = 0;
		var unreadCount = 0;
		var isTabActive = true;
		var originalTitle = document.title;
		var isBlinking = false;

		// Track tab visibility
		document.addEventListener('visibilitychange', function () {
			isTabActive = !document.hidden;
			if (isTabActive) {
				stopBlinking();
				setFavicon('default');
				document.title = originalTitle;
			} else {
				if (unreadCount > 0) {
					startBlinking();
				}
			}
		});

		// Handle focus/blur
		window.addEventListener('focus', function () {
			isTabActive = true;
			stopBlinking();
			setFavicon('default');
		});

		window.addEventListener('blur', function () {
			isTabActive = false;
		});

		function setFavicon(type) {
			var links = document.getElementsByTagName('link');
			var iconLink = null;

			for (var i = 0; i < links.length; i++) {
				if (links[i].rel.indexOf('icon') !== -1) {
					iconLink = links[i];
					break;
				}
			}

			if (!iconLink) {
				iconLink = document.createElement('link');
				iconLink.rel = 'icon';
				iconLink.type = 'image/svg+xml';
				document.head.appendChild(iconLink);
			}

			switch (type) {
				case 'notification':
					iconLink.href = 'assets/img/favicon-notification.svg';
					break;
				case 'typing':
					iconLink.href = 'assets/img/favicon-typing.svg';
					break;
				default:
					iconLink.href = 'assets/img/favicon-default.svg';
					break;
			}
		}

		function startBlinking() {
			if (isBlinking || isTabActive) return;
			isBlinking = true;
			blinkCount = 0;
			setFavicon('notification');

			blinkInterval = setInterval(function () {
				blinkCount++;
				if (blinkCount % 2 === 0) {
					document.title = originalTitle;
				} else {
					var msg =
						unreadCount > 1
							? '(' + unreadCount + ') Pesan Baru — Messager'
							: '(1) Pesan Baru — Messager';
					document.title = msg;
				}
			}, 1000);
		}

		function stopBlinking() {
			if (!isBlinking) return;
			isBlinking = false;
			if (blinkInterval) {
				clearInterval(blinkInterval);
				blinkInterval = null;
			}
			document.title = originalTitle;
		}

		function notifyNewMessage(count) {
			unreadCount = count || unreadCount + 1;
			if (!isTabActive) {
				startBlinking();
			}
		}

		function resetUnreadCount() {
			unreadCount = 0;
			if (isTabActive) {
				stopBlinking();
				setFavicon('default');
			}
		}

		setFavicon('default');

		return {
			notifyNewMessage: notifyNewMessage,
			resetUnreadCount: resetUnreadCount,
			setTyping: function (isTyping) {
				if (!isTabActive && isTyping) {
					setFavicon('typing');
				} else if (!isTabActive) {
					setFavicon('default');
				}
			}
		};
	})();

	// ═══════ UTILITIES ═══════
	function apiUrl(action) {
		return 'api.php?action=' + encodeURIComponent(action);
	}

	function fmtTime(dt) {
		if (!dt) return '';
		try {
			var d = new Date(dt.replace(' ', 'T'));
			if (isNaN(d.getTime())) return '';
			var hh = String(d.getHours()).padStart(2, '0');
			var mm = String(d.getMinutes()).padStart(2, '0');
			return hh + ':' + mm;
		} catch (e) {
			return '';
		}
	}

	function fmtDate(dt) {
		if (!dt) return '';
		try {
			var d = new Date(dt.replace(' ', 'T'));
			if (isNaN(d.getTime())) return '';
			var today = new Date();
			if (d.toDateString() === today.toDateString()) return 'Hari ini';
			var yesterday = new Date(today);
			yesterday.setDate(yesterday.getDate() - 1);
			if (d.toDateString() === yesterday.toDateString()) return 'Kemarin';
			return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
		} catch (e) {
			return '';
		}
	}

	function escapeHtml(s) {
		return String(s || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}

	function truncate(s, max) {
		if (!s) return '';
		return s.length > max ? s.substring(0, max) + '…' : s;
	}

	// ═══════ SOCKET.IO ═══════
	function initSocket() {
		if (typeof io === 'undefined' || !io || !state.me) {
			console.warn(
				'[Messager] ⚠️ Socket.io not available — falling back to polling mode.'
			);
			console.warn(
				'[Messager] 💡 For real-time features, run the Socket.io server:'
			);
			console.warn('[Messager]    1. Double-click: start.bat');
			console.warn('[Messager]    2. Or run: npm start');
			return;
		}

		var host = window.location.hostname || 'localhost';
		state.socket = io('http://' + host + ':3000', {
			reconnection: true,
			reconnectionDelay: 2000,
			reconnectionAttempts: 100
		});

		state.socket.on('connect', function () {
			console.log('[Messager] Socket connected:', state.socket.id);
			state.socket.emit('register', { userId: state.me.id });
		});

		state.socket.on('reconnect', function () {
			if (state.me) {
				state.socket.emit('register', { userId: state.me.id });
			}
		});

		state.socket.on('online_list', function (data) {
			state.onlineSet = new Set(data.users || []);
			renderUsers();
		});

		state.socket.on('presence', function (data) {
			if (data.online) {
				state.onlineSet.add(data.userId);
			} else {
				state.onlineSet.delete(data.userId);
			}
			renderUsers();
			updatePeerStatus();
		});

		state.socket.on('incoming_message', function (data) {
			if (!data.message) return;
			var msg = data.message;
			if (state.peer && msg.sender_id == state.peer.id) {
				state.sinceId = Math.max(state.sinceId, msg.id);
				renderIncoming(msg);
				markRead(state.peer.id);
				TabManager.resetUnreadCount();
			} else {
				showNotification(msg);
				TabManager.notifyNewMessage();
			}
			refreshUsers();
		});

		state.socket.on('message_delivered', function (data) {
			updateTickInDOM(data.messageId, 2);
		});

		state.socket.on('messages_read_ack', function (data) {
			if (state.peer && state.peer.id == data.readByUserId) {
				$('.tick-sent, .tick-delivered').each(function () {
					$(this).removeClass('tick-sent tick-delivered').addClass('tick-read');
				});
			}
		});

		state.socket.on('typing_indicator', function (data) {
			if (state.peer && data.userId == state.peer.id) {
				if (data.isTyping) {
					$('#typingBar').stop(true).slideDown(150);
					$('#peerSub').text('sedang mengetik...').addClass('online-text');
					TabManager.setTyping(true);
				} else {
					$('#typingBar').stop(true).slideUp(150);
					updatePeerStatus();
					TabManager.setTyping(false);
				}
			}
		});

		state.socket.on('message_removed', function () {
			if (state.peer) pollMessages(true);
		});

		// ─── System Reset by Admin ───
		state.socket.on('system_reset', function (data) {
			var msg =
				data && data.message
					? data.message
					: 'Semua kontak telah direset oleh Admin. Silakan login ulang.';
			forceLogout(msg);
		});
	}

	function emitNewMessage(receiverId, message) {
		if (state.socket && state.socket.connected) {
			state.socket.emit('new_message', {
				receiverId: receiverId,
				message: message
			});
		}
	}

	function emitTyping(receiverId, isTyping) {
		if (state.socket && state.socket.connected) {
			state.socket.emit('typing', {
				receiverId: receiverId,
				isTyping: isTyping
			});
		}
	}

	function emitMessagesRead(senderId) {
		if (state.socket && state.socket.connected && state.me) {
			state.socket.emit('messages_read', {
				senderId: senderId,
				readByUserId: state.me.id
			});
		}
	}

	// ═══════ NICKNAME ═══════
	function showNickModal() {
		var win = $('#nicknameModal')
			.kendoWindow({
				title: false,
				modal: true,
				visible: false,
				resizable: false,
				draggable: false,
				width: 420,
				actions: []
			})
			.data('kendoWindow');
		win.center().open();
		setTimeout(function () {
			$('#nicknameInput').trigger('focus');
		}, 200);
	}

	function hideNickModal() {
		var w = $('#nicknameModal').data('kendoWindow');
		if (w) w.close();
	}

	function setNickError(msg) {
		if (!msg) {
			$('#nickError').hide().text('');
			return;
		}
		$('#nickError').show().text(msg);
	}

	function updateHeaderName() {
		if (!state.me) return;
		$('#meName').text(state.me.nickname);
		var isAdm =
			state.me.nickname.toLowerCase() === 'admin' ||
			state.me.nickname.toLowerCase().startsWith('admin-');
		if (isAdm) {
			$('#btnClearAllUsers').show();
			$('#btnChangeAdminPass').show();
		} else {
			$('#btnClearAllUsers').hide();
			$('#btnChangeAdminPass').hide();
		}
	}

	// Forced logout — when server says our user no longer exists
	function forceLogout(reason) {
		if (state._forceLogoutFired) return; // prevent multiple pop-ups
		state._forceLogoutFired = true;

		// 1. Clear local session immediately
		localStorage.removeItem('messager_nickname');
		localStorage.removeItem('messager_old_user_id');
		if (state.socket) state.socket.disconnect();

		// 2. Clear UI immediately so user sees the "reset" state
		state.me = null;
		state.peer = null;
		state.users = [];
		$('#meName').text('—');
		$('#userList')
			.empty()
			.append('<div class="empty-state"><p>Mereset sistem...</p></div>');
		$('#chat').hide().empty();
		$('#welcomeScreen').show();
		$('#peerName').text('Pilih kontak');
		$('#peerSub').text('Pilih kontak dari daftar di samping');
		$('.sidebar').removeClass('open');
		$('.sidebar-backdrop').removeClass('active');

		var msg = reason || 'Sesi Anda telah berakhir. Silakan login ulang.';

		// 3. Show notification
		kendo.alert(msg).then(function () {
			// 4. Final step: reload to bring up the nickname modal fresh
			location.reload();
		});
	}

	function ensureMe() {
		if (state.me) {
			updateHeaderName();
			return $.Deferred().resolve().promise();
		}
		return $.getJSON(apiUrl('me')).then(function (r) {
			if (r && r.ok && r.me) {
				state.me = r.me;
				updateHeaderName();
				localStorage.setItem('messager_old_user_id', state.me.id);
			}
		});
	}

	function tryAutoNick() {
		var saved = (localStorage.getItem('messager_nickname') || '').trim();
		if (!saved) return $.Deferred().resolve(false).promise();
		return $.post(apiUrl('set_nickname'), { nickname: saved }).then(
			function (r) {
				if (r && r.ok) {
					state.me = r.me;
					updateHeaderName();
					localStorage.setItem('messager_old_user_id', state.me.id);
					return true;
				}
				return false;
			},
			function () {
				localStorage.removeItem('messager_nickname');
				return false;
			}
		);
	}

	function saveNick(nick) {
		setNickError('');
		var postData = { nickname: nick };
		var oldUserId = localStorage.getItem('messager_old_user_id');
		if (oldUserId) {
			postData.old_user_id = oldUserId;
		}

		return $.post(apiUrl('set_nickname'), postData).then(
			function (r) {
				if (r && r.ok) {
					state.me = r.me;
					updateHeaderName();
					localStorage.setItem('messager_nickname', state.me.nickname);
					localStorage.setItem('messager_old_user_id', state.me.id); // store last known id persistently
					hideNickModal();
					return true;
				}
				setNickError('Gagal: ' + (r && r.error ? r.error : 'unknown'));
				return false;
			},
			function (xhr) {
				var msg = 'Gagal menyimpan nickname.';
				if (xhr && xhr.responseJSON) {
					var err = xhr.responseJSON.error;
					if (err === 'nickname_taken')
						msg = 'Nickname sedang digunakan. Coba yang lain.';
					else if (err === 'invalid_nickname')
						msg = 'Nickname minimal 2 karakter (maks 40).';
					else if (err === 'nickname_chars')
						msg = 'Nickname hanya boleh huruf/angka/spasi/._-';
				}
				setNickError(msg);
				return false;
			}
		);
	}

	// ═══════ USER LIST ═══════
	function initUserList() {
		$('#userList').empty();
		for (var i = 0; i < 3; i++) {
			$('#userList').append(
				'<div class="user-skeleton"><div class="skel-avatar"></div><div class="skel-lines"><div class="skel-line"></div><div class="skel-line"></div></div></div>'
			);
		}
	}

	function renderUsers(filter) {
		var $list = $('#userList');
		$list.empty();
		var users = state.users;
		if (filter) {
			var q = filter.toLowerCase();
			users = users.filter(function (u) {
				return u.nickname.toLowerCase().indexOf(q) !== -1;
			});
		}
		if (!users.length) {
			$list.append(
				'<div class="empty-state"><div><i class="fa-solid fa-users"></i></div><p>Belum ada kontak ditemukan.<br/>Ajak rekan kerja untuk bergabung!</p></div>'
			);
			return;
		}
		users.forEach(function (u) {
			var active = state.peer && state.peer.id == u.id;
			var isOnline =
				state.onlineSet.has(parseInt(u.id)) || parseInt(u.is_online) === 1;
			var lastMsg = u.last_message ? truncate(u.last_message, 35) : '';
			var lastTime = u.last_message_time ? fmtDate(u.last_message_time) : '';
			var unread = parseInt(u.unread_count) || 0;
			var $item = $(
				'<div class="user-item ' +
					(active ? 'active' : '') +
					'" data-id="' +
					u.id +
					'">' +
					'<div class="user-left">' +
					'<div class="user-avatar ' +
					(isOnline ? 'online' : '') +
					'"><i class="fa-solid fa-user"></i>' +
					(isOnline ? '<div class="online-dot"></div>' : '') +
					'</div>' +
					'<div class="user-info"><div class="user-name">' +
					escapeHtml(u.nickname) +
					'</div>' +
					'<div class="user-last-msg">' +
					escapeHtml(lastMsg) +
					'</div></div>' +
					'</div>' +
					'<div class="user-meta"><span class="user-time">' +
					escapeHtml(lastTime) +
					'</span>' +
					(unread > 0
						? '<span class="user-unread">' + unread + '</span>'
						: '') +
					'</div></div>'
			);
			$item.on('click', function () {
				selectPeer(u);
			});
			$list.append($item);
		});
	}

	function refreshUsers() {
		if (!state.me) return;
		return $.getJSON(apiUrl('users'))
			.then(function (r) {
				if (r && r.ok) {
					state.users = r.users || [];
					state.users.forEach(function (u) {
						if (parseInt(u.is_online) === 1)
							state.onlineSet.add(parseInt(u.id));
						else state.onlineSet.delete(parseInt(u.id));
					});
					renderUsers($('#searchContactInput').val());
				}
			})
			.fail(function (xhr) {
				// If server returns 401 (user no longer exists), force logout
				if (xhr.status === 401) {
					forceLogout(
						'Akun Anda telah dihapus oleh Admin. Silakan login ulang.'
					);
				}
			});
	}

	// ═══════ CHAT ═══════
	function initChat() {
		var chat = $('#chat')
			.kendoChat({
				user: {
					id: (state.me && state.me.id) || 'me',
					name: (state.me && state.me.nickname) || 'Me'
				},
				toolbar: { toggleable: false },
				sendMessage: function (e) {
					// Kendo has ALREADY auto-rendered this message as a white bubble.
					// We need to remove that duplicate since our poll will render the proper version.
					setTimeout(function () {
						// Kendo automatically generates a plain text bubble when sending.
						// Since our app relies on polling/sockets to render rich bubbles, we must sweep
						// and delete ANY raw text bubbles rendered by Kendo.
						// By scanning ALL bubbles (not just the last group), we prevent race conditions
						// where a peer message arrives before this timeout triggers.
						$('#chat .k-bubble').each(function () {
							// A genuine auto-echo bubble has no rich UI wrapper and no marker
							if (
								$(this).find('.msg-bubble-wrap').length === 0 &&
								String($(this).text()).indexOf('__MSG_MARKER_') === -1
							) {
								var $grp = $(this).closest('.k-message-group');
								$(this).remove();
								if ($grp.find('.k-bubble').length === 0) {
									$grp.remove();
								}
							}
						});
					}, 30);

					if (!state.peer) return;
					var text = String(e.text || '').trim();
					if (!text) return;
					sendText(text);
				}
			})
			.data('kendoChat');
		state.chat = chat;

		scheduleEnhanceComposerButtons();

		// Track typing
		$('#chat').on('input', 'textarea, input', function () {
			if (!state.peer) return;
			if (!state.isTyping) {
				state.isTyping = true;
				emitTyping(state.peer.id, true);
			}
			clearTimeout(state.typingTimer);
			state.typingTimer = setTimeout(function () {
				state.isTyping = false;
				if (state.peer) emitTyping(state.peer.id, false);
			}, 2000);
		});

		// Paste image support
		$('#chat').on('paste', function (ev) {
			if (!state.peer) return;
			var e = ev.originalEvent;
			if (!e || !e.clipboardData || !e.clipboardData.items) return;
			var items = e.clipboardData.items;
			for (var i = 0; i < items.length; i++) {
				if (items[i].type && items[i].type.indexOf('image/') === 0) {
					var file = items[i].getAsFile();
					if (file) {
						ev.preventDefault();
						uploadFile(file);
						return;
					}
				}
			}
		});
	}

	function findComposerBox() {
		var $root = $('#chat');
		var $box = $root.find('.k-message-box').first();
		if ($box.length) return $box;
		$box = $root.find('.k-chat-footer').first();
		if ($box.length) return $box;
		var $ta = $root.find('textarea').first();
		if ($ta.length) {
			var $closest = $ta
				.closest(
					'form, .k-input, .k-textarea, .k-chat, .k-chat-footer, .k-chat-input, .k-message-box, div'
				)
				.first();
			if ($closest.length) return $closest;
		}
		return $();
	}

	function scheduleEnhanceComposerButtons() {
		var tries = 0;
		var tick = function () {
			tries++;
			if (enhanceComposerButtons()) return;
			if (tries < 25) setTimeout(tick, 120);
		};
		tick();
	}

	function enhanceComposerButtons() {
		var $box = findComposerBox();
		if (!$box.length) return false;
		if ($box.find('.composer-tools').length) return true;

		var $tools = $('<div class="composer-tools"></div>');
		var $attach = $(
			'<button type="button" class="composer-btn composer-attach-btn" title="Kirim file" aria-label="Kirim file"><i class="fa-solid fa-paperclip"></i></button>'
		);
		var $emoji = $(
			'<button type="button" class="composer-btn composer-emoji-btn" title="Emoji" aria-label="Emoji"><i class="fa-regular fa-face-smile"></i></button>'
		);
		$tools.append($emoji, $attach);

		var $ta = $('#chat').find('textarea').first();
		if ($ta.length) {
			$ta.before($tools);
		} else {
			$box.prepend($tools);
		}

		// Move emojiPopup into the chat-pane for proper absolute positioning
		var $popup = $('#emojiPopup');
		var $chatPane = $('#chatPane');
		if (!$popup.parent().is($chatPane)) {
			$popup.appendTo($chatPane);
		}

		// Attachment click handler
		$attach.on('click', function (ev) {
			ev.stopPropagation();
			ev.preventDefault();
			if (!state.peer) return;
			$('#filePicker').val('').trigger('click');
		});

		// Emoji click handler — simple show/hide toggle
		$emoji.on('click', function (ev) {
			ev.stopPropagation();
			ev.preventDefault();
			var $ep = $('#emojiPopup');
			if ($ep.is(':visible')) {
				$ep.hide();
			} else {
				$ep.show();
			}
		});

		// Close emoji on outside click
		$(document)
			.off('click.messagerEmoji')
			.on('click.messagerEmoji', function (ev) {
				var $t = $(ev.target);
				if ($t.closest('#emojiPopup').length) return;
				if ($t.closest('.composer-emoji-btn').length) return;
				$('#emojiPopup').hide();
			});

		return true;
	}

	// ═══════ PEER SELECTION ═══════
	function selectPeer(u) {
		state.peer = { id: parseInt(u.id), nickname: u.nickname };
		state.sinceId = 0;
		state.replyTo = null;

		$('#peerName').text(u.nickname);
		updatePeerStatus();
		renderUsers($('#searchContactInput').val());

		$('#welcomeScreen').hide();
		$('#chat').show();
		$('#hintLine').show();

		// Hide and remove reply preview when switching peers
		$('#replyPreviewBar').remove();
		state.replyTo = null;

		clearChat();
		pollMessages(true);
		markRead(u.id);

		if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
			closeSidebar();
		}
	}

	function updatePeerStatus() {
		if (!state.peer) return;
		var isOnline = state.onlineSet.has(parseInt(state.peer.id));
		if (isOnline) {
			$('#peerSub').text('online').addClass('online-text');
		} else {
			var user = state.users.find(function (u) {
				return parseInt(u.id) === state.peer.id;
			});
			var lastSeen =
				user && user.last_seen
					? 'terakhir dilihat ' + fmtTime(user.last_seen)
					: 'offline';
			$('#peerSub').text(lastSeen).removeClass('online-text');
		}
	}

	function clearChat() {
		if (state.chat) {
			state.chat.destroy();
			$('#chat').empty();
		}
		initChat();
	}

	// ═══════ REPLY ═══════
	function showReplyPreview(msgId, senderName, text) {
		if (!msgId || !senderName) return;
		state.replyTo = {
			id: msgId,
			sender_name: senderName,
			text: text || ''
		};

		// Create or update reply preview inside chat footer
		var $chatFooter = $('#chat').find('.k-message-box, .k-chat-footer').first();
		if ($chatFooter.length === 0) return;

		var $previewBar = $('#replyPreviewBar');
		if ($previewBar.length === 0) {
			// Create preview bar dynamically
			$previewBar = $(
				'<div class="reply-preview-bar" id="replyPreviewBar" style="display:none">' +
					'<div class="reply-preview-content">' +
					'<div class="reply-preview-sender" id="replyPreviewSender"></div>' +
					'<div class="reply-preview-text" id="replyPreviewText"></div>' +
					'</div>' +
					'<button class="reply-preview-close" id="btnCloseReply" title="Batalkan balasan" aria-label="Close Reply">' +
					'<i class="fa-solid fa-xmark"></i>' +
					'</button>' +
					'</div>'
			);
			$previewBar.insertBefore($chatFooter);
		}

		$('#replyPreviewSender').text('↩ Balas ke ' + senderName);
		$('#replyPreviewText').text(text || '[Media]');
		$('#replyPreviewBar').stop(true).slideDown(150);

		// Focus input
		var $ta = $('#chat').find('textarea').first();
		if ($ta.length) $ta.trigger('focus');
	}

	function hideReplyPreview() {
		state.replyTo = null;
		var $bar = $('#replyPreviewBar');
		if ($bar.length > 0) {
			$bar.stop(true).slideUp(150, function () {
				$(this).remove(); // Remove from DOM after hiding
			});
		}
	}

	// ═══════ FORWARD ═══════
	function showForwardModal(msgId) {
		if (!msgId) return;
		var $modal = $('#forwardModal');
		var $list = $('#forwardUserList');
		$list.empty();

		if (!state.users || state.users.length === 0) {
			$list.html(
				'<p style="padding:15px;color:#999;text-align:center">Tidak ada kontak tersedia.</p>'
			);
		} else {
			state.users.forEach(function (u) {
				var $item = $(
					'<div class="fwd-user-item">' +
						'<div class="fwd-user-avatar">' +
						(u.nickname ? u.nickname.charAt(0).toUpperCase() : '?') +
						'</div>' +
						'<div class="fwd-user-name">' +
						escapeHtml(u.nickname) +
						'</div>' +
						'</div>'
				);
				$item.on('click', function () {
					doForward(msgId, u.id, u.nickname);
				});
				$list.append($item);
			});
		}

		var win = $modal.data('kendoWindow');
		if (!win) {
			win = $modal
				.show()
				.kendoWindow({
					title: 'Teruskan Pesan',
					modal: true,
					visible: false,
					resizable: false,
					width: 320,
					actions: ['Close']
				})
				.data('kendoWindow');
		}
		win.center().open();
	}

	function doForward(originalMsgId, receiverId, receiverName) {
		$.post(apiUrl('forward_message'), {
			receiver_id: receiverId,
			original_message_id: originalMsgId
		}).then(function (r) {
			if (r && r.ok) {
				// Close forward modal
				var win = $('#forwardModal').data('kendoWindow');
				if (win) win.close();

				// Emit via socket
				emitNewMessage(receiverId, {
					id: r.message_id,
					sender_id: state.me.id,
					receiver_id: receiverId,
					message_text: 'Pesan diteruskan',
					forwarded_from_id: originalMsgId,
					status: 1,
					type: 'text',
					created_at: r.created_at
				});

				// If we're chatting with the forward target, refresh
				if (state.peer && state.peer.id === receiverId) {
					pollMessages(true);
				}

				// Show brief confirmation
				showToast('Pesan diteruskan ke ' + receiverName);
			}
		});
	}

	var appNotif = null;
	function initAppNotification() {
		appNotif = $('#appNotification')
			.kendoNotification({
				position: { pinned: true, top: 20, right: 20 },
				autoHideAfter: 4000,
				stacking: 'down',
				templates: [
					{
						type: 'success',
						template:
							'<div class="k-notification-msg" style="background:var(--green-50);border:1px solid var(--green-200);border-left:4px solid var(--green-500);color:var(--text-primary);padding:12px 16px;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.1);display:flex;align-items:center;gap:12px;"><div style="font-size:20px;color:var(--green-500);"><i class="#= iconClass #"></i></div><div><div style="font-size:14px;">#= text #</div></div></div>'
					},
					{
						type: 'msg',
						template:
							'<div class="k-notification-msg" style="background:var(--green-50);border:1px solid var(--green-200);border-left:4px solid var(--green-500);color:var(--text-primary);padding:12px 16px;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.1);display:flex;align-items:center;gap:12px;cursor:pointer;"><div style="font-size:20px;color:var(--green-500);"><i class="#= iconClass #"></i></div><div><div style="font-weight:bold;font-size:14px;margin-bottom:2px;">#= title #</div><div style="font-size:13px;opacity:0.9;">#= text #</div></div></div>'
					}
				]
			})
			.data('kendoNotification');
	}

	function showToast(text) {
		if (appNotif)
			appNotif.show(
				{ text: escapeHtml(text), iconClass: 'fa-solid fa-check' },
				'success'
			);
	}

	// ═══════ MESSAGES ═══════
	var _renderSeq = 0;

	// Render a placeholder into Kendo Chat then replace its content with raw HTML
	function renderRichBubble(htmlContent, user, isMeManual) {
		_renderSeq++;
		var marker = '__MSG_MARKER_' + _renderSeq + '__';
		var isMe = isMeManual === true;
		if (!isMe && user && state.me && user.name === state.me.nickname)
			isMe = true;

		state.chat.renderMessage({ type: 'text', text: marker }, user);

		// Fungsi untuk menemukan marker dan apply class alignment
		function applyBubble(attempt) {
			var $msgList = $('.k-message-list');
			var $bubbles = $msgList.find('.k-bubble');
			var found = false;
			for (var i = $bubbles.length - 1; i >= 0; i--) {
				var $b = $bubbles.eq(i);
				if ($b.text().indexOf(marker) !== -1) {
					$b.html(htmlContent);
					var $group = $b.closest('.k-message-group');
					// Hapus semua class alignment lama, tambah yang benar
					$group.removeClass('msg-group-me msg-group-peer k-alt');
					$group.addClass(isMe ? 'msg-group-me' : 'msg-group-peer');
					found = true;
					break;
				}
			}
			// Retry jika Kendo belum render DOM (max 3x)
			if (!found && attempt < 3) {
				setTimeout(function () {
					applyBubble(attempt + 1);
				}, 60);
			} else {
				scrollChatBottom();
			}
		}

		applyBubble(0);
	}

	function renderIncoming(m) {
		if (!state.chat) return;
		var fromMe = state.me && parseInt(m.sender_id) === parseInt(state.me.id);
		var user = fromMe
			? { id: state.me ? state.me.id : 'me', name: state.me.nickname }
			: {
					id: state.peer ? state.peer.id : 'peer',
					name: state.peer ? state.peer.nickname : 'Peer'
				};

		// Cache for reply/forward lookup
		state.messageCache[m.id] = m;

		// Determine sender name for reply purposes (DEFINE EARLY for use in buttons)
		var senderDisplayName = fromMe
			? state.me.nickname
			: state.peer
				? state.peer.nickname
				: 'Peer';

		var timeStr = fmtTime(m.created_at);
		var tickHtml = '';
		if (fromMe) {
			var tickClass = 'tick-sent';
			if (parseInt(m.status) === 2) tickClass = 'tick-delivered';
			if (parseInt(m.status) === 3) tickClass = 'tick-read';
			tickHtml =
				' <span class="tick ' +
				tickClass +
				'" data-msg-id="' +
				m.id +
				'"></span>';
		}
		var timeBlock =
			'<span class="msg-time">' + escapeHtml(timeStr) + tickHtml + '</span>';

		// Build action buttons (reply + forward + delete)
		var actionBtns =
			'<div class="msg-actions" data-id="' +
			m.id +
			'">' +
			'<button class="msg-action-btn msg-reply-btn" data-id="' +
			m.id +
			'" data-sender-name="' +
			escapeHtml(senderDisplayName) +
			'" title="Balas"><i class="fa-solid fa-reply"></i></button>' +
			'<button class="msg-action-btn msg-fwd-btn" data-id="' +
			m.id +
			'" title="Teruskan"><i class="fa-solid fa-share"></i></button>' +
			(fromMe
				? '<button class="msg-action-btn msg-del-btn" data-id="' +
					m.id +
					'" title="Hapus"><i class="fa-solid fa-trash-can"></i></button>'
				: '') +
			'</div>';

		// Forwarded label
		var fwdLabel = '';
		if (m.forwarded_from_id) {
			var fwdName = m.fwd_from_name || 'seseorang';
			fwdLabel =
				'<div class="fwd-label"><i class="fa-solid fa-share"></i> Diteruskan dari ' +
				escapeHtml(fwdName) +
				'</div>';
		}

		// Reply quote
		var replyQuote = '';
		if (m.reply_to_id && m.reply_text && m.reply_sender_name) {
			replyQuote =
				'<div class="reply-quote">' +
				'<div class="reply-quote-sender">' +
				escapeHtml(m.reply_sender_name) +
				'</div>' +
				'<div class="reply-quote-text">' +
				escapeHtml(m.reply_text) +
				'</div>' +
				'</div>';
		}

		var dataAttr =
			'data-msg-id="' +
			m.id +
			'" data-sender-name="' +
			escapeHtml(senderDisplayName) +
			'"';

		var html = '';

		if (m.type === 'text' || m.type === 'none') {
			html =
				'<div class="msg-bubble-wrap" ' +
				dataAttr +
				'>' +
				actionBtns +
				fwdLabel +
				replyQuote +
				'<div class="msg-text-body">' +
				escapeHtml(m.message_text || '') +
				'</div>' +
				timeBlock +
				'</div>';
		} else if ((m.type === 'image' || m.file_type === 'image') && m.file_url) {
			html =
				'<div class="msg-bubble-wrap" ' +
				dataAttr +
				'>' +
				actionBtns +
				fwdLabel +
				replyQuote +
				'<div class="img-message"><a href="' +
				escapeHtml(m.file_url) +
				'" target="_blank" rel="noopener"><img src="' +
				escapeHtml(m.file_url) +
				'" style="max-width:100%;border-radius:12px;display:block"/></a></div>' +
				(m.message_text
					? '<div class="msg-text-body">' +
						escapeHtml(m.message_text) +
						'</div>'
					: '') +
				timeBlock +
				'</div>';
		} else if ((m.type === 'video' || m.file_type === 'video') && m.file_url) {
			html =
				'<div class="msg-bubble-wrap" ' +
				dataAttr +
				'>' +
				actionBtns +
				fwdLabel +
				replyQuote +
				'<div style="max-width:320px"><video controls style="max-width:100%;border-radius:12px" preload="metadata"><source src="' +
				escapeHtml(m.file_url) +
				'"></video></div>' +
				(m.message_text
					? '<div class="msg-text-body">' +
						escapeHtml(m.message_text) +
						'</div>'
					: '') +
				timeBlock +
				'</div>';
		} else if (
			(m.type === 'file' || m.file_type === 'document') &&
			m.file_url
		) {
			var name = m.file_name || 'download';
			html =
				'<div class="msg-bubble-wrap" ' +
				dataAttr +
				'>' +
				actionBtns +
				fwdLabel +
				replyQuote +
				'<a href="' +
				escapeHtml(m.file_url) +
				'" target="_blank" rel="noopener" class="file-message"><div class="file-icon"><i class="fa-solid fa-file-arrow-down"></i></div><div class="file-info"><div class="file-info-name">' +
				escapeHtml(name) +
				'</div></div></a>' +
				timeBlock +
				'</div>';
		} else {
			// Fallback
			html =
				'<div class="msg-bubble-wrap" ' +
				dataAttr +
				'>' +
				actionBtns +
				fwdLabel +
				replyQuote +
				'<div class="msg-text-body">' +
				escapeHtml(m.message_text || '[Media]') +
				'</div>' +
				timeBlock +
				'</div>';
		}

		renderRichBubble(html, user, fromMe);
	}

	function pollMessages(immediate) {
		if (!state.peer || !state.me) return;
		if (state.polling) return;
		state.polling = true;

		var url =
			apiUrl('messages') +
			'&with_user_id=' +
			encodeURIComponent(state.peer.id) +
			'&since_id=' +
			encodeURIComponent(state.sinceId);

		$.getJSON(url)
			.then(function (r) {
				if (r && r.ok) {
					var msgs = r.messages || [];
					msgs.forEach(function (m) {
						state.sinceId = Math.max(state.sinceId, parseInt(m.id));
						renderIncoming(m);
					});
					if (msgs.length > 0) scrollChatBottom();
				}
			})
			.always(function () {
				state.polling = false;
				clearTimeout(state.pollTimer);
				var interval = state.socket && state.socket.connected ? 5000 : 1200;
				state.pollTimer = setTimeout(
					function () {
						pollMessages(false);
					},
					immediate ? 500 : interval
				);
			});
	}

	function sendText(text) {
		var postData = { receiver_id: state.peer.id, message_text: text };
		if (state.replyTo) {
			postData.reply_to_id = state.replyTo.id;
		}
		console.log('[Messager] Sending message:', postData);

		return $.post(apiUrl('send_text'), postData).then(function (r) {
			console.log('[Messager] API Response:', r);
			if (r && r.ok) {
				emitNewMessage(state.peer.id, {
					id: r.message_id,
					sender_id: state.me.id,
					receiver_id: state.peer.id,
					message_text: text,
					file_type: 'none',
					status: 1,
					type: 'text',
					reply_to_id: postData.reply_to_id || null,
					reply_text: state.replyTo ? state.replyTo.text : null,
					reply_sender_name: state.replyTo ? state.replyTo.sender_name : null,
					created_at: r.created_at || new Date().toISOString()
				});
				state.isTyping = false;
				emitTyping(state.peer.id, false);
			}
			// Clear reply state after sending
			hideReplyPreview();
			pollMessages(true);
		});
	}

	function uploadFile(file) {
		if (!state.peer) return;
		var fd = new FormData();
		fd.append('receiver_id', String(state.peer.id));
		fd.append('file', file, file.name || 'upload');
		if (state.replyTo) {
			fd.append('reply_to_id', state.replyTo.id);
		}
		console.log(
			'[Messager] Uploading file with reply_to:',
			state.replyTo ? state.replyTo.id : 'none'
		);

		return $.ajax({
			url: apiUrl('upload'),
			method: 'POST',
			data: fd,
			processData: false,
			contentType: false
		}).then(function (r) {
			if (r && r.ok) {
				emitNewMessage(state.peer.id, {
					id: r.message_id,
					sender_id: state.me.id,
					receiver_id: state.peer.id,
					file_url: r.file_url,
					file_name: r.file_name,
					file_type: r.file_type,
					type:
						r.file_type === 'image'
							? 'image'
							: r.file_type === 'video'
								? 'video'
								: 'file',
					status: 1,
					created_at: new Date().toISOString()
				});
			}
			// Clear reply state after upload
			hideReplyPreview();
			pollMessages(true);
		});
	}

	function deleteMessage(msgId) {
		kendo.confirm('Hapus pesan ini?').then(
			function () {
				$.post(apiUrl('delete_message'), { message_id: msgId }).then(
					function (r) {
						if (r && r.ok) {
							if (state.socket && state.socket.connected && state.peer) {
								state.socket.emit('message_deleted', {
									receiverId: state.peer.id,
									messageId: msgId
								});
							}
							// Refresh chat
							state.sinceId = 0;
							clearChat();
							pollMessages(true);
						}
					}
				);
			},
			function () {}
		);
	}

	function markRead(fromUserId) {
		$.post(apiUrl('mark_read'), { from_user_id: fromUserId });
		emitMessagesRead(fromUserId);
	}

	function updateTickInDOM(messageId, newStatus) {
		var tickClass =
			newStatus === 3
				? 'tick-read'
				: newStatus === 2
					? 'tick-delivered'
					: 'tick-sent';
		$('[data-msg-id="' + messageId + '"]')
			.filter('.tick')
			.removeClass('tick-sent tick-delivered tick-read')
			.addClass(tickClass);
	}

	function scrollChatBottom() {
		setTimeout(function () {
			var $msgList = $('.k-message-list');
			if ($msgList.length) $msgList.scrollTop($msgList[0].scrollHeight);
		}, 100);
	}

	// ═══════ EMOJI (FIXED — proper emoji array) ═══════
	function initEmoji() {
		// Use an explicit array to avoid surrogate pair issues with .split("")
		var emojis = [
			'😀',
			'😁',
			'😂',
			'🤣',
			'😊',
			'😍',
			'😘',
			'😎',
			'😢',
			'😭',
			'😡',
			'👍',
			'👎',
			'🙏',
			'🎉',
			'❤️',
			'🔥',
			'✨',
			'✅',
			'❌',
			'🤝',
			'🤔',
			'😉',
			'😴',
			'🤯',
			'🤩',
			'😅',
			'😇',
			'🥳',
			'😮',
			'😱',
			'😋',
			'😜',
			'🤗',
			'🙌',
			'👏',
			'💯',
			'🥰',
			'😤',
			'😈',
			'👻',
			'💀',
			'☠️',
			'🎭',
			'🎪',
			'🎨',
			'🎵',
			'🎶',
			'🏆',
			'⚽',
			'🏀',
			'🎯',
			'🚀',
			'✈️',
			'🌍',
			'💻',
			'📱',
			'💡',
			'📌',
			'📎',
			'🗂️',
			'💼',
			'☕',
			'🍕',
			'🍔',
			'🍩',
			'🧁',
			'🎂',
			'🍰',
			'🥤',
			'🍺',
			'🍷',
			'🌹',
			'🌻',
			'🌈',
			'⭐',
			'💎',
			'🔑',
			'💬',
			'👋'
		];
		var $grid = $('#emojiGrid').empty();
		emojis.forEach(function (e) {
			var $b = $('<button type="button" class="emoji-btn"></button>').text(e);
			$b.on('click', function (ev) {
				ev.stopPropagation();
				ev.preventDefault();
				insertEmoji(e);
			});
			$grid.append($b);
		});
	}

	function insertEmoji(e) {
		var $root = $('#chat');
		var $ta = $root.find('textarea').first();
		if ($ta.length) {
			var el = $ta.get(0);
			var start = el.selectionStart || 0;
			var end = el.selectionEnd || 0;
			var val = $ta.val() || '';
			$ta.val(val.slice(0, start) + e + val.slice(end));
			var pos = start + e.length;
			el.selectionStart = el.selectionEnd = pos;
			$ta.trigger('input').trigger('focus');
			$('#emojiPopup').hide();
			return;
		}
		var $inp = $root.find("input[type='text'], input.k-input-inner").first();
		if ($inp.length) {
			$inp
				.val(($inp.val() || '') + e)
				.trigger('input')
				.trigger('focus');
			$('#emojiPopup').hide();
			return;
		}
		var $ce = $root.find("[contenteditable='true']").first();
		if ($ce.length) {
			$ce.append(document.createTextNode(e));
			$ce.trigger('input').trigger('focus');
			$('#emojiPopup').hide();
		}
	}

	// ═══════ NOTIFICATIONS ═══════
	function showNotification(msg) {
		var senderName = 'Pesan baru';
		var user = state.users.find(function (u) {
			return parseInt(u.id) === parseInt(msg.sender_id);
		});
		if (user) senderName = user.nickname;
		var text = msg.message_text || '[Media]';

		if (appNotif) {
			var popup = appNotif.show(
				{
					title: escapeHtml(senderName),
					text: escapeHtml(truncate(text, 60)),
					iconClass: 'fa-solid fa-comment'
				},
				'msg'
			);
			if (user && popup && popup.length) {
				popup.on('click', function () {
					selectPeer(user);
				});
			}
		}

		try {
			var audio = new Audio(
				'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVggoeFgHhziKCqn4BhQE1peX2BfHJ6j6OqnX1aQFJ0gIWDfHV+j5+nmXlVPVZ1g4mGfnV9jJymmHZRO1l5h4uIf3Z+ipijlHFMOV57iY2KgXh+ioqPjm1IOmB/jo6LhH2AhYSHhWlFOmSEkJGLh4GCgYCBgmhDPGeHk5OMiYSEgH5/gGZBPmqJlJeOi4aGgHx8f2RAPm2Mlp2UkIuKg3t7e2M/QW+PmJ+XlI+OiX58e2RAQW+QmqCYlpCSi4B+fGRBQXGSm6GZl5KUjIKAfWRBQXOUnKObl5OVjYSCfmRCQ3SUnaOcmpSVjoSEfmVDQ3aVnaSdmpWWjoaEf2ZEQ3iXnaWdm5aYj4iFf2ZERHmYnqaenJaZkIqHgGdFRHqYn6eenZeakYuIgWdGRXuZoKienpiakouJgmhHRXuaoKienpmcko2KhGlIR3yaoamfn5mcko2LhGpISH2boKqgoJqdlI6MhWpJSH6coaqhoZuelI+NhmpKSX6doauioZuflZCOh2tKSoGfoqyjoZyjl5KQiWtLSoKgoq2ko5ykl5ORiWxMS4Ogpaylo52kmJWSimxNS4SipaynpJ2mmZaTi21OTIajp62npZ2nmpaUi25PTIajqK2npZ6nmpeUjW5QTYekqa2opqCompeWjW9RTYilqa6op6CpmpmWjm9STomkqq6pqKGqmpqXj3BTT4mlq66pqKGrm5uXkHFUUIqmq6+pqaKsnJuYkHFVUIqnrK+qq6KsnZyZ'
			);
			audio.volume = 0.3;
			audio.play().catch(function () {});
		} catch (e) {}
	}

	// ═══════ SEARCH ═══════
	function toggleSearchChat() {
		state.searchOpen = !state.searchOpen;
		if (state.searchOpen) {
			$('#searchChatBar').slideDown(150);
			$('#searchChatInput').focus();
		} else {
			$('#searchChatBar').slideUp(150);
			$('#searchChatInput').val('');
		}
	}

	// ═══════ SIDEBAR (mobile) ═══════
	function openSidebar() {
		$('.sidebar').addClass('open');
		$('.sidebar-backdrop').addClass('active');
	}
	function closeSidebar() {
		$('.sidebar').removeClass('open');
		$('.sidebar-backdrop').removeClass('active');
	}

	// ═══════ HEARTBEAT ═══════
	function startHeartbeat() {
		clearInterval(state.heartbeatTimer);
		state.heartbeatTimer = setInterval(function () {
			if (!state.me) return;
			$.post(apiUrl('heartbeat')).fail(function (xhr) {
				if (xhr.status === 401) {
					forceLogout(
						'Akun Anda telah dihapus oleh Admin. Silakan login ulang.'
					);
				}
			});
			// Also refresh user list periodically (detects reset too)
			refreshUsers();
		}, 8000);
	}

	// ═══════ BIND UI ═══════
	function bindUi() {
		// Nickname
		$('#btnNickSave').on('click', function () {
			var nick = ($('#nicknameInput').val() || '').trim();
			if (nick) saveNick(nick);
		});
		$('#nicknameInput').on('keydown', function (e) {
			if (e.key === 'Enter') $('#btnNickSave').trigger('click');
		});

		// Contacts / refresh
		$('#btnRefreshUsers').on('click', function () {
			if (
				window.matchMedia &&
				window.matchMedia('(max-width: 900px)').matches
			) {
				$('.sidebar').hasClass('open') ? closeSidebar() : openSidebar();
			}
			refreshUsers();
		});

		$('#btnMobileMenu').on('click', function () {
			openSidebar();
		});
		$('#searchContactInput').on('input', function () {
			renderUsers($(this).val());
		});

		// File picker
		$('#filePicker').on('change', function () {
			var f = this.files && this.files[0];
			if (f) uploadFile(f);
		});

		// Logout
		$('#btnLogout').on('click', function () {
			kendo.confirm('Keluar dari Messager?').then(
				function () {
					$.post(apiUrl('logout')).always(function () {
						if (state.me) {
							localStorage.setItem('messager_old_user_id', state.me.id);
						}
						state.me = null;
						state.peer = null;
						localStorage.removeItem('messager_nickname');
						if (state.socket) state.socket.disconnect();
						location.reload();
					});
				},
				function () {}
			);
		});

		// Search
		$('#btnSearchChat, #btnSearch').on('click', function () {
			toggleSearchChat();
		});
		$('#btnCloseSearchChat').on('click', function () {
			toggleSearchChat();
		});
		$('#searchChatInput').on('input', function () {
			var q = $(this).val().trim();
			if (q.length < 2 || !state.peer) return;
			$.getJSON(
				apiUrl('search_messages') +
					'&q=' +
					encodeURIComponent(q) +
					'&with_user_id=' +
					state.peer.id
			);
		});

		// Clear chat (single user)
		$('#btnClearChat').on('click', function () {
			if (!state.peer) return;
			kendo
				.confirm(
					'Hapus semua pesan dengan ' + escapeHtml(state.peer.nickname) + '?'
				)
				.then(
					function () {
						$.post(apiUrl('clear_chat'), { with_user_id: state.peer.id }).then(
							function () {
								clearChat();
								state.sinceId = 0;
								refreshUsers();
							}
						);
					},
					function () {}
				);
		});

		// Clear All Chats (all users for current user)
		$('#btnClearAllChats').on('click', function () {
			kendo
				.confirm(
					'PERINGATAN: Hapus SELURUH riwayat percakapan dengan SEMUA kontak?'
				)
				.then(
					function () {
						$.post(apiUrl('clear_chat_all')).then(function () {
							if (state.peer) clearChat();
							state.sinceId = 0;
							refreshUsers();
						});
					},
					function () {}
				);
		});

		// Reset System (Clear all users globally)
		$('#btnClearAllUsers').on('click', function () {
			showAdminPassModal(
				'Reset Server',
				'PERINGATAN KERAS: Proses ini akan MENGHAPUS SEMUA AKUN dan OBROLAN! Masukkan Password Master Admin:'
			).then(
				function (pass) {
					if (!pass) return;
					$.post(apiUrl('clear_all_users'), { admin_pass: pass })
						.then(function (r) {
							if (r && r.ok) {
								// Broadcast reset to all other clients BEFORE we reload
								if (state.socket && state.socket.connected) {
									state.socket.emit('system_reset', {
										message:
											'Semua kontak telah direset oleh Admin. Silakan login ulang.'
									});
								}
								state.me = null;
								state.peer = null;
								localStorage.removeItem('messager_nickname');
								localStorage.removeItem('messager_old_user_id');
								if (state.socket) state.socket.disconnect();
								location.reload();
							}
						})
						.fail(function (xhr) {
							var msg =
								xhr.responseJSON && xhr.responseJSON.error
									? xhr.responseJSON.error
									: 'Akses Ditolak / Sandi Salah.';
							kendo.alert('Gagal: ' + escapeHtml(msg));
						});
				},
				function () {}
			);
		});

		// Change Admin Password
		$('#btnChangeAdminPass').on('click', function () {
			showAdminPassModal(
				'Ganti Password',
				'Masukkan Password Admin LAMA Anda:'
			).then(function (oldPass) {
				if (!oldPass) return;
				showAdminPassModal(
					'Ganti Password',
					'Masukkan Password Admin BARU (min 4 karakter):'
				).then(function (newPass) {
					if (!newPass || newPass.length < 4) {
						kendo.alert('Password baru minimal 4 karakter.');
						return;
					}
					$.post(apiUrl('change_admin_pass'), {
						old_pass: oldPass,
						new_pass: newPass
					})
						.then(function (r) {
							if (r && r.ok)
								kendo.alert('Berhasil! Password admin telah diubah.');
						})
						.fail(function (xhr) {
							var msg =
								xhr.responseJSON && xhr.responseJSON.error
									? xhr.responseJSON.error
									: 'Gagal mengganti password.';
							kendo.alert('Error: ' + escapeHtml(msg));
						});
				});
			});
		});

		// Delegate: Forward button
		$(document).on('click', '.msg-fwd-btn', function (ev) {
			var msgId = $(this).attr('data-id');
			showForwardModal(msgId);
		});

		// Delegate: Reply button
		$(document).on('click', '.msg-reply-btn', function (ev) {
			ev.stopPropagation();
			ev.preventDefault();
			var msgId = $(this).attr('data-id');
			var senderName = $(this).attr('data-sender-name') || 'Peer';
			// Get message text from the bubble
			var $bubble = $(this).closest('.msg-bubble-wrap');
			var msgText = $bubble.find('.msg-text-body').text() || '[Media]';
			showReplyPreview(msgId, senderName, msgText);
		});

		// Close reply preview (delegated event for dynamic elements)
		$(document).on('click', '#btnCloseReply', function () {
			hideReplyPreview();
		});

		// Delegate: Delete button
		$(document).on('click', '.msg-del-btn', function (ev) {
			var msgId = $(this).attr('data-id');
			if (msgId) {
				kendo.confirm('Hapus pesan ini?').then(
					function () {
						$.post(apiUrl('delete_message'), { message_id: msgId }).then(
							function (r) {
								if (r && r.ok) {
									pollMessages(true);
									refreshUsers();
								}
							}
						);
					},
					function () {}
				);
			}
		});

		// Sidebar backdrop
		$('body').append(
			'<div class="sidebar-backdrop" id="sidebarBackdrop"></div>'
		);
		$(document).on('click', '#sidebarBackdrop', function () {
			closeSidebar();
		});

		// Window focus — mark read
		$(window).on('focus', function () {
			if (state.peer) markRead(state.peer.id);
		});
	}

	// ═══════ START ═══════
	function startLoops() {
		clearInterval(state.userTimer);
		state.userTimer = setInterval(function () {
			refreshUsers();
		}, 3000);
		startHeartbeat();
		pollMessages(true);
	}

	// ═══════ ADMIN PASS MODAL ═══════
	function showAdminPassModal(title, hint) {
		var dfd = $.Deferred();
		var $modal = $('#adminPassModal');
		var $input = $('#adminModalPassInput');
		var $btnOk = $('#btnAdminModalOk');
		var $btnCancel = $('#btnAdminModalCancel');

		$('#adminModalHint').text(hint);

		var win = $modal.data('kendoWindow');
		var textBox = $input.data('kendoTextBox');

		if (!win) {
			win = $modal
				.show()
				.kendoWindow({
					title: title || 'Admin Authentication',
					modal: true,
					visible: false,
					resizable: false,
					width: 350,
					actions: ['Close'],
					close: function () {
						dfd.reject();
					}
				})
				.data('kendoWindow');

			$btnCancel.on('click', function () {
				win.close();
			});
			$btnOk.on('click', function () {
				var val = $input.val();
				win.unbind('close');
				win.close();
				win.bind('close', function () {
					dfd.reject();
				});
				dfd.resolve(val);
			});
		}

		if (!textBox) {
			// Initialize Kendo TextBox
			textBox = $input
				.kendoTextBox({
					placeholder: 'Password...'
				})
				.data('kendoTextBox');

			// Force initial type
			$input.attr('type', 'password');

			// Inject Eye Toggle into Kendo's wrapper for perfect positioning
			var $wrapper = textBox.wrapper;
			$wrapper.css({
				position: 'relative',
				display: 'flex',
				'align-items': 'center'
			});

			var $eye = $(
				'<button type="button" class="admin-pass-eye" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);border:none;background:none;color:#999;cursor:pointer;padding:4px;z-index:10;display:flex;align-items:center;"><i class="fa-solid fa-eye-slash"></i></button>'
			);
			$wrapper.append($eye);
			$input.css('padding-right', '36px');

			$eye.on('click', function (ev) {
				ev.preventDefault();
				ev.stopPropagation();
				var isPass = $input.attr('type') === 'password';
				$input.attr('type', isPass ? 'text' : 'password');
				$(this).find('i').toggleClass('fa-eye fa-eye-slash');
				$input.trigger('focus');
			});

			$input.on('keydown', function (e) {
				if (e.key === 'Enter') $btnOk.trigger('click');
				if (e.key === 'Escape') $btnCancel.trigger('click');
			});
		} else {
			win.title(title || 'Admin Authentication');
			$input.attr('type', 'password');
			textBox.wrapper
				.find('.admin-pass-eye i')
				.removeClass('fa-eye')
				.addClass('fa-eye-slash');
			textBox.value('');
		}

		win.center().open();
		setTimeout(function () {
			$input.trigger('focus');
		}, 100);
		return dfd.promise();
	}

	// ═══════ APP BOOT ═══════
	$(function () {
		initAppNotification();
		initUserList();
		bindUi();
		initEmoji();

		if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches)
			openSidebar();

		function bootAfterNick() {
			if (!state.me) {
				showNickModal();
				var waitNick = function () {
					if (!state.me) return setTimeout(waitNick, 300);
					startApp();
				};
				waitNick();
				return;
			}
			startApp();
		}

		function startApp() {
			updateHeaderName();
			initChat();
			refreshUsers();
			startLoops();
			setTimeout(function () {
				initSocket();
			}, 500);
		}

		tryAutoNick().then(
			function (ok) {
				if (ok) {
					startApp();
					return;
				}
				ensureMe().then(
					function () {
						bootAfterNick();
					},
					function () {
						bootAfterNick();
					}
				);
			},
			function () {
				ensureMe().then(
					function () {
						bootAfterNick();
					},
					function () {
						bootAfterNick();
					}
				);
			}
		);
	});
})();
