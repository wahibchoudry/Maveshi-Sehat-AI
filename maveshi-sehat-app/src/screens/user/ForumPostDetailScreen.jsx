import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, FlatList, TouchableOpacity, ActivityIndicator, Alert, Image } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import { useNavigation, useRoute } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/ForumPostDetailScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import { getAvatarLetter, getForumTimeAgo, pickForumImage } from '../../utils/forumHelpers';
import ScreenHeader from '../../components/common/ScreenHeader';
import useBottomSpace from '../../hooks/useBottomSpace';
import KeyboardPadding from '../../components/common/KeyboardPadding';

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

export default function ForumPostDetailScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};
  const listSpace = useBottomSpace(12, 8);
  const inputSpace = useBottomSpace(10);

  const [profile, setProfile] = useState(getProfile());
  const userName = profile.userName || profile.fullName || params.userName || '';
  const { postId } = params;
  const userId = params.userId || profile.userId || null;

  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [replyImage, setReplyImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [likedComments, setLikedComments] = useState(new Set());

  
  const [replyingTo, setReplyingTo] = useState(null); 

  const flatListRef = useRef(null);
  const inputRef = useRef(null);

  
  useEffect(() => {
    const unsubscribeProfile = subscribeProfile((updatedProfile) => {
      setProfile(updatedProfile);
    });
    return () => unsubscribeProfile();
  }, []);

  const fetchPostDetails = useCallback(async () => {
    if (!postId) return;
    try {
      const response = await apiFetch(`${BASE_URL}/api/forum/posts/${postId}`);
      if (!response.ok) throw new Error('Failed to fetch post details');
      const data = await response.json();
      setPost(data.post);
      
      const allComments = data.comments || [];
      setComments(allComments);
    } catch (error) {
      console.error('Error fetching post details:', error);
      Alert.alert(t('Error'), t('Failed to load post details. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    fetchPostDetails();
  }, [fetchPostDetails]);

  const handlePickReplyImage = (source) => pickForumImage(source, 'reply', setReplyImage);

  const promptReplyImageSource = () => {
    Alert.alert(
      t('Attach Photo to Reply'),
      t('Choose photo source'),
      [
        { text: t('Take Photo'), onPress: () => handlePickReplyImage('camera') },
        { text: t('Choose from Gallery'), onPress: () => handlePickReplyImage('gallery') },
        { text: t('Cancel'), style: 'cancel' },
      ]
    );
  };

  const handleSendReply = async () => {
    const trimmed = replyText.trim();
    if (!trimmed && !replyImage) {
      Alert.alert(t('Required'), t('Please enter a reply message or attach a photo.'));
      return;
    }
    if (trimmed && trimmed.length < 2 && !replyImage) {
      Alert.alert(t('Required'), t('Reply message must be at least 2 characters long.'));
      return;
    }
    if (!userName) {
      Alert.alert(t('Not Logged In'), t('Please log in to post a reply.'));
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('userName', userName.trim());
      formData.append('comment', trimmed || (replyImage ? '[Photo attached]' : ''));
      if (userId) formData.append('userId', String(userId));
      if (replyingTo) formData.append('parentCommentId', String(replyingTo.id));
      if (replyImage) {
        formData.append('image', {
          uri: replyImage.uri,
          name: replyImage.name,
          type: replyImage.type,
        });
      }

      const response = await apiFetch(`${BASE_URL}/api/forum/posts/${postId}/comments`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setReplyText('');
        setReplyImage(null);
        setReplyingTo(null);
        await fetchPostDetails();
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 350);
      } else {
        Alert.alert(t('Error'), t(data.error || 'Failed to post reply. Please try again.'));
      }
    } catch (error) {
      console.error('Error posting comment:', error);
      Alert.alert(t('Network Error'), t('Could not post reply. Please check your connection.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLikePost = async () => {
    if (!post) return;
    if (isLiked) {
      Alert.alert(t('Already Liked'), t('You have already liked this post.'));
      return;
    }
    try {
      const response = await apiFetch(`${BASE_URL}/api/forum/posts/${post.id}/like`, {
        method: 'POST',
      });
      if (response.ok) {
        const data = await response.json();
        setIsLiked(true);
        setPost((prev) => ({ ...prev, likes_count: data.likesCount }));
      }
    } catch (error) {
      console.error('Error liking post:', error);
    }
  };

  const handleLikeComment = async (commentId) => {
    if (likedComments.has(commentId)) {
      Alert.alert(t('Already Liked'), t('You already liked this reply.'));
      return;
    }
    try {
      const response = await apiFetch(`${BASE_URL}/api/forum/comments/${commentId}/like`, {
        method: 'POST',
      });
      if (response.ok) {
        const data = await response.json();
        setLikedComments((prev) => new Set([...prev, commentId]));
        setComments((prev) =>
          prev.map((c) =>
            c.id === commentId ? { ...c, likes_count: data.likesCount } : c
          )
        );
      }
    } catch (error) {
      console.error('Error liking comment:', error);
    }
  };

  const handleReplyToComment = (comment) => {
    setReplyingTo({ id: comment.id, authorName: comment.author_name });
    setReplyText('');
    
    setTimeout(() => inputRef.current?.focus(), 100);
  };

  const cancelReply = () => {
    setReplyingTo(null);
    setReplyText('');
  };

  const handleDeletePost = () => {
    Alert.alert(
      t('Delete Post'),
      t('Are you sure you want to delete this post and all its replies? This action cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await apiFetch(`${BASE_URL}/api/forum/posts/${postId}`, {
                method: 'DELETE',
              });
              if (response.ok) {
                Alert.alert(t('Success'), t('Post deleted successfully.'));
                navigation.goBack();
              } else {
                Alert.alert(t('Error'), 'Failed to delete post.');
              }
            } catch (err) {
              console.error('Delete post error:', err);
              Alert.alert(t('Error'), 'Network error deleting post.');
            }
          },
        },
      ]
    );
  };

  const handleDeleteComment = (commentId) => {
    Alert.alert(
      t('Delete Comment'),
      t('Are you sure you want to delete this reply? This action cannot be undone.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await apiFetch(`${BASE_URL}/api/forum/comments/${commentId}`, {
                method: 'DELETE',
              });
              if (response.ok) {
                setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_comment_id !== commentId));
                Alert.alert(t('Success'), t('Comment deleted.'));
              } else {
                Alert.alert(t('Error'), 'Failed to delete comment.');
              }
            } catch (err) {
              console.error('Delete comment error:', err);
              Alert.alert(t('Error'), 'Network error deleting comment.');
            }
          },
        },
      ]
    );
  };

  
  const buildThreadedComments = () => {
    const topLevel = comments.filter((c) => !c.parent_comment_id);
    const replies = comments.filter((c) => !!c.parent_comment_id);
    return topLevel.map((c) => ({
      ...c,
      replies: replies.filter((r) => r.parent_comment_id === c.id),
    }));
  };

  const renderReplyItem = (reply) => {
    const isLiked = likedComments.has(reply.id);
    const isVet = reply.author_role === 'vet';
    return (
      <View key={reply.id.toString()} style={styles.nestedReplyCard}>
        <View style={styles.commentHeader}>
          <View style={[styles.commentAvatar, styles.replyAvatar, (isVet ? styles.avatarVet : styles.avatarFarmer)]}>
            <Text style={styles.commentAvatarText}>{getAvatarLetter(reply.author_name)}</Text>
          </View>
          <View style={styles.commentAuthorInfo}>
            <View style={styles.vetRow}>
              <Text style={styles.commentAuthorName}>{reply.author_name}</Text>
              {isVet && (
                <View style={styles.vetBadge}>
                  <MaterialCommunityIcons name="check-decagram" size={9} color="#FFF" style={styles.vetBadgeIcon} />
                  <Text style={styles.vetBadgeText}>{t('Vet')}</Text>
                </View>
              )}
            </View>
            <Text style={styles.commentTime}>{getForumTimeAgo(reply.created_at)}</Text>
          </View>
        </View>
        <Text style={styles.commentBodyText}>{reply.comment}</Text>
        {reply.image_url ? (
          <View style={styles.commentImageWrapper}>
            <Image
              source={{ uri: resolveAppImageUrl(reply.image_url) }}
              style={styles.commentImage}
              resizeMode="cover"
            />
          </View>
        ) : null}
        
        <View style={styles.nestedReplyCardRow}>
          <TouchableOpacity
            style={styles.commentActionRow}
            onPress={() => handleLikeComment(reply.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather name="heart" size={12} color={isLiked ? colors.accentRed : colors.textMuted} style={styles.commentActionIcon} />
            <Text style={[styles.commentActionText, isLiked && styles.likedText]}>
              {(reply.likes_count > 0 ? `${reply.likes_count} ` : '') + (isLiked ? t('Liked') : t('Like'))}
            </Text>
          </TouchableOpacity>

          {((reply.user_id && reply.user_id === userId) ||
            (reply.author_name && userName && reply.author_name.toLowerCase().trim() === userName.toLowerCase().trim())) && (
            <TouchableOpacity
              onPress={() => handleDeleteComment(reply.id)}
              style={styles.nestedReplyCardButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="trash-2" size={13} color={colors.accentRed} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderCommentItem = ({ item }) => {
    const isVet = item.author_role === 'vet';
    const isCommentLiked = likedComments.has(item.id);

    return (
      <View style={styles.commentCard}>
        
        <View style={styles.commentHeader}>
          <View style={[styles.commentAvatar, (isVet ? styles.avatarVet : styles.replyAvatarFarmer)]}>
            <Text style={styles.commentAvatarText}>{getAvatarLetter(item.author_name)}</Text>
          </View>
          <View style={styles.commentAuthorInfo}>
            <View style={styles.vetRow}>
              <Text style={styles.commentAuthorName}>{item.author_name}</Text>
              {isVet && (
                <View style={styles.vetBadge}>
                  <MaterialCommunityIcons name="check-decagram" size={10} color="#FFF" style={styles.vetBadgeIcon} />
                  <Text style={styles.vetBadgeText}>{t('Verified Vet')}</Text>
                </View>
              )}
            </View>
            <Text style={styles.commentTime}>{getForumTimeAgo(item.created_at)}</Text>
          </View>
        </View>

        
        <Text style={styles.commentBodyText}>{item.comment}</Text>
        {item.image_url ? (
          <View style={styles.commentImageWrapper}>
            <Image
              source={{ uri: resolveAppImageUrl(item.image_url) }}
              style={styles.commentImage}
              resizeMode="cover"
            />
          </View>
        ) : null}

        
        <View style={styles.commentActionsRow}>
          <View style={styles.inlineRow}>
            <TouchableOpacity
              style={styles.commentActionBtn}
              onPress={() => handleLikeComment(item.id)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather
                name="heart"
                size={14}
                color={isCommentLiked ? colors.accentRed : '#BBB'}
                style={styles.commentActionBtnIcon}
              />
              <Text style={[styles.commentActionText, isCommentLiked && styles.likedText]}>
                {(item.likes_count > 0 ? `${item.likes_count} ` : '') + (isCommentLiked ? t('Liked') : t('Like'))}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.commentActionBtn, styles.replyButton]}
              onPress={() => handleReplyToComment(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="corner-down-right" size={14} color={colors.primary} style={styles.commentActionBtnIcon} />
              <Text style={[styles.commentActionText, styles.replyText]}>
                {t('Reply') + (item.replies && item.replies.length > 0 ? ` (${item.replies.length})` : '')}
              </Text>
            </TouchableOpacity>
          </View>

          {((item.user_id && item.user_id === userId) ||
            (item.author_name && userName && item.author_name.toLowerCase().trim() === userName.toLowerCase().trim())) && (
            <TouchableOpacity
              onPress={() => handleDeleteComment(item.id)}
              style={styles.nestedReplyCardButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="trash-2" size={14} color={colors.accentRed} />
            </TouchableOpacity>
          )}
        </View>

        
        {item.replies && item.replies.length > 0 && (
          <View style={styles.nestedRepliesContainer}>
            <View style={styles.nestedLine} />
            <View style={styles.nestedRepliesContainerBox}>
              {item.replies.map((reply) => renderReplyItem(reply))}
            </View>
          </View>
        )}
      </View>
    );
  };

  const renderHeaderComponent = () => {
    if (!post) return null;
    const isTrending = post.category === 'Trending' || post.likes_count >= 20;

    return (
      <View style={styles.postDetailContainer}>
        <View style={styles.originalPostCard}>
          <View style={styles.cardHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getAvatarLetter(post.author_name)}</Text>
            </View>
            <View style={styles.authorInfo}>
              <View style={styles.inlineRow}>
                <Text style={styles.authorName}>{post.author_name}</Text>
                {isTrending && (
                  <Feather name="trending-up" size={13} color={colors.accentAmber} style={styles.authorInfoIcon} />
                )}
              </View>
              <Text style={styles.timeAgo}>{getForumTimeAgo(post.created_at)}</Text>
            </View>
            <View style={styles.cardHeaderRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>{t(post.category)}</Text>
              </View>
              {((post.user_id && post.user_id === userId) ||
                (post.author_name && userName && post.author_name.toLowerCase().trim() === userName.toLowerCase().trim())) && (
                <TouchableOpacity
                  onPress={handleDeletePost}
                  style={styles.nestedReplyCardButton}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Feather name="trash-2" size={16} color={colors.accentRed} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {post.title ? <Text style={styles.postTitle}>{post.title}</Text> : null}
          <Text style={styles.postDescription}>{post.description}</Text>

          {post.image_url ? (
            <View style={styles.detailImageWrapper}>
              <Image
                source={{ uri: resolveAppImageUrl(post.image_url) }}
                style={styles.detailImage}
                resizeMode="cover"
              />
            </View>
          ) : null}

          <View style={styles.likesRow}>
            <TouchableOpacity style={styles.likeButton} onPress={handleLikePost}>
              <Feather
                name="heart"
                size={18}
                color={isLiked ? colors.accentRed : colors.textMuted}
                style={styles.likeButtonIcon}
              />
              <Text style={[styles.likesCountText, isLiked && styles.likedText]}>
                {post.likes_count} {isLiked ? t('Liked!') : t('Like')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.repliesTitleRow}>
          <Feather name="message-square" size={15} color={colors.primary} style={styles.likeButtonIcon} />
          <Text style={styles.repliesTitle}>
            {t('Replies')}{' '}
            <Text style={styles.repliesCount}>({comments.length})</Text>
          </Text>
        </View>

        {comments.length === 0 && (
          <View style={styles.noRepliesBox}>
            <MaterialCommunityIcons name="chat-outline" size={36} color={colors.textMuted} />
            <Text style={styles.noRepliesText}>{t('No replies yet — be the first!')}</Text>
          </View>
        )}
      </View>
    );
  };

  const threadedComments = buildThreadedComments();

  return (
    <View style={styles.screen}>
      <ScreenHeader title={t('Discussion')} />

      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t('Loading discussion...')}</Text>
        </View>
      ) : (
        <KeyboardPadding style={styles.chatArea}>
          <FlatList
            ref={flatListRef}
            data={threadedComments}
            renderItem={renderCommentItem}
            keyExtractor={(item) => item.id.toString()}
            ListHeaderComponent={renderHeaderComponent}
            contentContainerStyle={[
              styles.listContainer,
              listSpace,
            ]}
            showsVerticalScrollIndicator={false}
          />

          
          {replyingTo && (
            <View style={styles.replyBanner}>
              <Feather name="corner-down-right" size={14} color={colors.primary} style={styles.likeButtonIcon} />
              <Text style={styles.replyBannerText} numberOfLines={1}>
                {t('Replying to')} <Text style={styles.replyBannerName}>{replyingTo.authorName}</Text>
              </Text>
              <TouchableOpacity onPress={cancelReply} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          )}

          
          {replyImage && (
            <View style={styles.replyImagePreviewBar}>
              <Image source={{ uri: replyImage.uri }} style={styles.replyImageThumb} resizeMode="cover" />
              <Text style={styles.replyImagePreviewBarText} numberOfLines={1}>
                {replyImage.name}
              </Text>
              <TouchableOpacity onPress={() => setReplyImage(null)} style={styles.replyImageRemoveBtn}>
                <Feather name="x" size={12} color="#FFF" />
              </TouchableOpacity>
            </View>
          )}

          <View style={[styles.inputContainer, inputSpace]}>
            <View style={styles.inputInner}>
              <View style={styles.inputAvatarSmall}>
                <Text style={styles.inputAvatarText}>{getAvatarLetter(userName)}</Text>
              </View>
              <TouchableOpacity
                style={styles.attachReplyBtn}
                onPress={promptReplyImageSource}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="camera" size={18} color={replyImage ? colors.primary : colors.textSecondary} />
              </TouchableOpacity>
              <TextInput
                ref={inputRef}
                style={styles.textInput}
                placeholder={
                  replyingTo
                    ? `${t('Reply to')} ${replyingTo.authorName}`
                    : t('Write a reply...')
                }
                placeholderTextColor={colors.textMuted}
                value={replyText}
                onChangeText={setReplyText}
                multiline
                maxLength={1000}
              />
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  ((!replyText.trim() && !replyImage) || submitting) && styles.sendButtonDisabled,
                ]}
                onPress={handleSendReply}
                disabled={(!replyText.trim() && !replyImage) || submitting}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <DirectionIcon name="send" size={17} color="#FFF" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardPadding>
      )}
    </View>
  );
}
