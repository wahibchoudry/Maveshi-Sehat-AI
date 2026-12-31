import React, { useState, useEffect, useCallback } from 'react';
import { View, FlatList, TouchableOpacity, Modal, ActivityIndicator, Alert, ScrollView, Share, Image } from 'react-native';
import { Text, TextInput } from '../../components/common/Text';
import DirectionIcon from '../../components/common/DirectionIcon';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getProfile, subscribeProfile } from '../../utils/profileStore';
import { t } from '../../utils/translate';
import { useTheme } from '../../utils/themeContext';
import { getStyles } from '../../styles/CommunityForumScreenStyles';
import { apiFetch } from '../../utils/apiClient';
import { resolveAppImageUrl } from '../../utils/imageUrl';
import { getAvatarLetter, getForumTimeAgo, pickForumImage } from '../../utils/forumHelpers';
import ScreenHeader from '../../components/common/ScreenHeader';
import SearchBox from '../../components/common/SearchBox';
import FarmerBottomNav from '../../components/common/FarmerBottomNav';
import VetBottomNav from '../../components/common/VetBottomNav';
import KeyboardPadding from '../../components/common/KeyboardPadding';

const BASE_URL = 'https://maveshi-sehat-api.onrender.com';

const CATEGORIES = [
  { id: 'All Posts', label: 'All Discussions', icon: 'message-square' },
  { id: 'Trending', label: 'Trending', icon: 'trending-up' },
  { id: 'Disease & Health', label: 'Disease & Health', icon: 'activity' },
  { id: 'Breeding', label: 'Breeding & Calving', icon: 'heart' },
  { id: 'Feed & Nutrition', label: 'Feed & Nutrition', icon: 'feather' },
  { id: 'General', label: 'General Advice', icon: 'help-circle' },
];

const MODAL_CATEGORIES = [
  { id: 'General', label: 'General Advice', icon: 'help-circle' },
  { id: 'Disease & Health', label: 'Disease & Health', icon: 'activity' },
  { id: 'Breeding', label: 'Breeding & Calving', icon: 'heart' },
  { id: 'Feed & Nutrition', label: 'Feed & Nutrition', icon: 'feather' },
];

export default function CommunityForumScreen() {
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params || {};

  const [profile, setProfile] = useState(getProfile());
  const userName = profile.userName || profile.fullName || params.userName || '';
  const userRole = profile.role || params.role || 'farmer';
  const userId = params.userId || profile.userId || null;

  const [posts, setPosts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All Posts');
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [likedPosts, setLikedPosts] = useState(new Set());

  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState('General');
  const [postDescription, setPostDescription] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribeProfile = subscribeProfile((updatedProfile) => {
      setProfile(updatedProfile);
    });
    return () => unsubscribeProfile();
  }, []);

  const fetchPosts = useCallback(async (isRefreshing = false) => {
    if (isRefreshing) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const categoryParam = activeCategory === 'All Posts' ? 'All' : activeCategory;
      const response = await apiFetch(`${BASE_URL}/api/forum/posts?category=${encodeURIComponent(categoryParam)}`);
      if (!response.ok) throw new Error('Failed to fetch posts');
      const data = await response.json();
      setPosts(Array.isArray(data) ? data : (data?.posts || []));
    } catch (error) {
      console.log('Error fetching posts:', error);
      setPosts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeCategory]);

  useFocusEffect(
    useCallback(() => {
      fetchPosts();
    }, [fetchPosts])
  );

  useEffect(() => {
    fetchPosts();
  }, [activeCategory]);

  const handleLikePost = async (postId) => {
    const alreadyLiked = likedPosts.has(postId);
    if (alreadyLiked) {
      Alert.alert(t('Already Liked'), t('You have already liked this post.'));
      return;
    }

    try {
      const response = await apiFetch(`${BASE_URL}/api/forum/posts/${postId}/like`, {
        method: 'POST',
      });
      if (response.ok) {
        const data = await response.json();
        setLikedPosts((prev) => new Set([...prev, postId]));
        setPosts((prevPosts) =>
          prevPosts.map((post) =>
            post.id === postId ? { ...post, likes_count: data.likesCount } : post
          )
        );
      } else {
        Alert.alert(t('Error'), t('Could not like this post. Try again.'));
      }
    } catch (error) {
      console.error('Error liking post:', error);
      Alert.alert(t('Network Error'), t('Could not like post. Check your connection.'));
    }
  };

  const handleDeletePost = (postId) => {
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
                setPosts((prev) => prev.filter((p) => p.id !== postId));
                Alert.alert(t('Success'), t('Post deleted successfully.'));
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

  const handlePickImage = (source) => pickForumImage(source, 'forum', setSelectedImage);

  const promptImageSource = () => {
    Alert.alert(
      t('Attach Photo'),
      t('Choose source for animal or symptom photo'),
      [
        { text: t('Take Photo'), onPress: () => handlePickImage('camera') },
        { text: t('Choose from Gallery'), onPress: () => handlePickImage('gallery') },
        { text: t('Cancel'), style: 'cancel' },
      ]
    );
  };

  const handleCreatePost = async () => {
    if (!userName) {
      Alert.alert(t('Not Logged In'), t('Please log in to post a discussion.'));
      return;
    }
    if (!postTitle.trim() || postTitle.trim().length < 5) {
      Alert.alert(t('Required'), t('Please enter a descriptive title for your post (minimum 5 characters).'));
      return;
    }
    if (!postDescription.trim() || postDescription.trim().length < 10) {
      Alert.alert(t('Required'), t('Please enter detailed information for your post (minimum 10 characters).'));
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('userName', userName.trim());
      formData.append('title', postTitle.trim());
      formData.append('description', postDescription.trim());
      formData.append('category', postCategory);
      if (userId) formData.append('userId', String(userId));
      if (selectedImage) {
        formData.append('image', {
          uri: selectedImage.uri,
          name: selectedImage.name,
          type: selectedImage.type,
        });
      }

      const response = await apiFetch(`${BASE_URL}/api/forum/posts`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setPostTitle('');
        setPostDescription('');
        setPostCategory('General');
        setSelectedImage(null);
        setCreateModalVisible(false);
        await fetchPosts();
        Alert.alert(t('Published!'), t('Your post has been shared with the community.'));
      } else {
        Alert.alert(t('Error'), t(data.error || 'Failed to publish post. Please try again.'));
      }
    } catch (error) {
      console.error('Error submitting post:', error);
      Alert.alert(t('Network Error'), t('Could not publish post. Please check your connection.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSharePost = async (post) => {
    try {
      const shareMsg = `Check out this discussion on Maveshi Sehat AI:\n\n"${post.title}"\n\nby ${post.author_name}\n\nJoin the livestock community to help and learn.`;
      await Share.share({
        message: shareMsg,
        title: t('Share Discussion'),
      });
    } catch (error) {
      console.error('Share error:', error);
    }
  };

  const handleSelectPost = (postId) => {
    navigation.navigate('ForumPostDetail', {
      postId,
      userName,
      userId,
    });
  };

  const filteredPosts = posts.filter((post) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (post.title && post.title.toLowerCase().includes(q)) ||
      (post.description && post.description.toLowerCase().includes(q)) ||
      (post.author_name && post.author_name.toLowerCase().includes(q))
    );
  });

  const renderPostItem = ({ item }) => {
    const isTrending = item.category === 'Trending' || (item.likes_count || 0) >= 20;
    const isLiked = likedPosts.has(item.id);
    const commentsCount = item.comments_count || 0;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => handleSelectPost(item.id)}
        activeOpacity={0.94}
      >
        <View style={styles.cardHeader}>
          <View style={styles.authorSection}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getAvatarLetter(item.author_name)}</Text>
            </View>
            <View style={styles.authorDetails}>
              <View style={styles.authorNameRow}>
                <Text style={styles.authorName}>{item.author_name || 'Farmer'}</Text>
                {item.author_role === 'vet' ? (
                  <View style={styles.vetBadge}>
                    <Feather name="check-circle" size={10} color={colors.primary} />
                    <Text style={styles.vetBadgeText}>{t('Verified Vet')}</Text>
                  </View>
                ) : (
                  <View style={styles.farmerBadge}>
                    <Feather name="user" size={10} color={colors.primary} />
                    <Text style={styles.farmerBadgeText}>{t('Farmer')}</Text>
                  </View>
                )}
              </View>
              <View style={styles.timeRow}>
                <Feather name="clock" size={10} color={colors.textMuted} />
                <Text style={styles.timeText}>{getForumTimeAgo(item.created_at)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.cardHeaderRow}>
            {item.category ? (
              <View style={styles.postCategoryBadge}>
                <Text style={styles.postCategoryBadgeText}>
                  {isTrending ? '🔥 ' : ''}{t(item.category)}
                </Text>
              </View>
            ) : null}

            {((item.user_id && item.user_id === userId) ||
              (item.author_name && userName && item.author_name.toLowerCase().trim() === userName.toLowerCase().trim())) && (
              <TouchableOpacity
                onPress={() => handleDeletePost(item.id)}
                style={styles.cardHeaderButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="trash-2" size={15} color={colors.accentRed} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {item.title ? (
          <Text style={styles.postTitle} numberOfLines={2}>
            {item.title}
          </Text>
        ) : null}

        <Text style={styles.descriptionText} numberOfLines={3}>
          {item.description}
        </Text>

        {item.image_url ? (
          <View style={styles.postImageContainer}>
            <Image
              source={{ uri: resolveAppImageUrl(item.image_url) }}
              style={styles.postImage}
              resizeMode="cover"
            />
          </View>
        ) : null}

        <View style={styles.cardDivider} />

        <View style={styles.cardFooter}>
          <View style={styles.footerLeft}>
            <TouchableOpacity
              style={[styles.actionChip, isLiked && styles.actionChipLiked]}
              onPress={() => handleLikePost(item.id)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={16}
                color={isLiked ? colors.accentRed : colors.textSecondary}
              />
              <Text style={[styles.actionChipText, isLiked && styles.actionChipTextLiked]}>
                {item.likes_count || 0}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => handleSelectPost(item.id)}
              activeOpacity={0.8}
            >
              <Feather name="message-square" size={14} color={colors.textSecondary} />
              <Text style={styles.actionChipText}>{commentsCount}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => handleSharePost(item)}
              activeOpacity={0.8}
            >
              <Feather name="share-2" size={14} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.viewMoreRow}>
            <Text style={styles.viewMoreText}>{t('View')}</Text>
            <DirectionIcon name="chevron-right" size={14} color={colors.primary} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconCircle}>
        <Feather name="message-circle" size={38} color={colors.primary} />
      </View>
      <Text style={styles.emptyText}>{t('No Discussions Found')}</Text>
      <Text style={styles.emptySubtext}>
        {searchQuery
          ? t('No results match your search. Try different keywords.')
          : t('Be the first in your farming community to ask a question or share advice!')}
      </Text>
      <TouchableOpacity
        style={styles.emptyCtaButton}
        onPress={() => setCreateModalVisible(true)}
        activeOpacity={0.85}
      >
        <Feather name="plus-circle" size={16} color="#FFFFFF" />
        <Text style={styles.emptyCtaButtonText}>{t('Ask a Question')}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('Community Forum')}
        back={false}
      >
        <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder={t('Search discussions, diseases, feed...')} />
      </ScreenHeader>

      {/* Main Content Area with Clean Background */}
      <View style={styles.mainContainer}>
        {/* Horizontal Category Carousel Filter */}
        <View style={styles.categoryScroll}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScrollContent}
          >
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.categoryPill, isActive && styles.categoryPillActive]}
                  onPress={() => setActiveCategory(cat.id)}
                  activeOpacity={0.8}
                >
                  <Feather
                    name={cat.icon}
                    size={13}
                    color={isActive ? '#FFFFFF' : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.categoryPillText,
                      isActive && styles.categoryPillTextActive,
                    ]}
                  >
                    {t(cat.label)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Discussion Posts Feed */}
        {loading && !refreshing ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>{t('Loading discussions...')}</Text>
          </View>
        ) : (
          <FlatList
            data={filteredPosts}
            renderItem={renderPostItem}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={[
              styles.listContainer,
              styles.listEnd,
            ]}
            refreshing={refreshing}
            onRefresh={() => fetchPosts(true)}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={renderEmptyState}
          />
        )}

        {/* Floating Action Button (FAB) */}
        <TouchableOpacity
          style={styles.fabButton}
          onPress={() => setCreateModalVisible(true)}
          activeOpacity={0.88}
        >
          <Feather name="plus" size={18} color="#FFFFFF" />
          <Text style={styles.fabButtonText}>{t('New Post')}</Text>
        </TouchableOpacity>
      </View>

      {userRole === 'vet'
        ? <VetBottomNav active="CommunityForum" params={{ userName, userId }} />
        : <FarmerBottomNav active="CommunityForum" params={{ userName, userId }} />}

      {/* Create Discussion Modal ("Form") */}
      <Modal
        visible={createModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <KeyboardPadding style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{t('Start a Discussion')}</Text>
                <Text style={styles.modalSubtitle}>
                  {t('Ask questions or share livestock experience')}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => {
                  setCreateModalVisible(false);
                  setPostTitle('');
                  setPostDescription('');
                  setPostCategory('General');
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={20} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* User Posting Identity Banner */}
              <View style={styles.userPostingBanner}>
                <View style={styles.userPostingAvatar}>
                  <Text style={styles.userPostingAvatarText}>
                    {getAvatarLetter(userName || 'User')}
                  </Text>
                </View>
                <View>
                  <Text style={styles.userPostingLabel}>{t('Posting as')}</Text>
                  <Text style={styles.userPostingName}>
                    {userName || t('Guest Farmer')} ({userRole === 'vet' ? t('Doctor / Vet') : t('Farmer')})
                  </Text>
                </View>
              </View>

              {/* Title Input */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>{t('Discussion Title *')}</Text>
                <View style={styles.formInputWrap}>
                  <TextInput
                    style={styles.formInput}
                    placeholder={t('e.g., Cow having high fever for 2 days')}
                    placeholderTextColor={colors.inputPlaceholder}
                    value={postTitle}
                    onChangeText={setPostTitle}
                    maxLength={150}
                    returnKeyType="next"
                  />
                </View>
              </View>

              {/* Topic Category Selection */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>{t('Topic Category *')}</Text>
                <View style={styles.categoryGrid}>
                  {MODAL_CATEGORIES.map((cat) => {
                    const isSelected = postCategory === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.categoryModalPill,
                          isSelected && styles.categoryModalPillActive,
                        ]}
                        onPress={() => setPostCategory(cat.id)}
                        activeOpacity={0.8}
                      >
                        <Feather
                          name={cat.icon}
                          size={13}
                          color={isSelected ? colors.primary : colors.textSecondary}
                        />
                        <Text
                          style={[
                            styles.categoryModalPillText,
                            isSelected && styles.categoryModalPillTextActive,
                          ]}
                        >
                          {t(cat.label)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Details Textarea */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>{t('Details / Symptoms *')}</Text>
                <View style={styles.formTextareaWrap}>
                  <TextInput
                    style={styles.formTextarea}
                    placeholder={t('Describe your issue, symptoms, duration, or advice in detail...')}
                    placeholderTextColor={colors.inputPlaceholder}
                    value={postDescription}
                    onChangeText={setPostDescription}
                    multiline
                    maxLength={2000}
                  />
                </View>
                <Text style={styles.charCount}>{postDescription.length}/2000</Text>
              </View>

              {/* Photo Attachment Section */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>{t('Attach Photo (Optional)')}</Text>
                {selectedImage ? (
                  <View style={styles.imagePreviewWrapper}>
                    <Image source={{ uri: selectedImage.uri }} style={styles.imagePreview} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.imageRemoveBtn}
                      onPress={() => setSelectedImage(null)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Feather name="x" size={14} color="#FFF" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.attachPhotoBtn}
                    onPress={promptImageSource}
                    activeOpacity={0.8}
                  >
                    <View style={styles.attachPhotoIconWrap}>
                      <Feather name="camera" size={20} color={colors.primary} />
                    </View>
                    <View style={styles.addAnimalOrBox}>
                      <Text style={styles.attachPhotoTitle}>{t('Add Animal or Symptom Photo')}</Text>
                      <Text style={styles.attachPhotoSub}>{t('Take photo or choose from gallery')}</Text>
                    </View>
                    <Feather name="plus" size={18} color={colors.primary} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Professional Guidance Tip */}
              <View style={styles.guidelineBox}>
                <Feather name="info" size={16} color={colors.primary} />
                <Text style={styles.guidelineText}>
                  {t('Advice from verified veterinarians carries a green badge. For critical life-threatening emergencies, please book an immediate telehealth consultation.')}
                </Text>
              </View>

              {!userName && (
                <View style={styles.warningBox}>
                  <Feather name="alert-circle" size={14} color={colors.accentRed} />
                  <Text style={styles.warningText}>
                    {t('You must be logged in to publish a discussion.')}
                  </Text>
                </View>
              )}

              {/* Submit CTA */}
              <TouchableOpacity
                style={[
                  styles.submitButton,
                  (submitting || !userName) && styles.publishDiscussionButton,
                ]}
                onPress={handleCreatePost}
                disabled={submitting || !userName}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <DirectionIcon name="send" size={16} color="#FFFFFF" />
                    <Text style={styles.submitButtonText}>{t('Publish Discussion')}</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardPadding>
      </Modal>
    </View>
  );
}
