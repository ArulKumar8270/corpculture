import NoticePost from "../../models/noticePostModel.js";
import { getOrCreateEngagementSettings } from "../../utils/engagementHelpers.js";

export const getPublicNoticeBoard = async (req, res) => {
    try {
        const settings = await getOrCreateEngagementSettings();
        const boardType = req.query.boardType;
        const groupId = req.query.groupId;
        const findQuery = { visible: true };
        if (settings.noticeBoardType === "Separate") {
            if (boardType) findQuery.boardType = boardType;
            if (groupId) findQuery.groupId = groupId;
        }
        if (!findQuery.groupId) {
            const hiddenIds = [...(settings.salesGroups || []), ...(settings.serviceGroups || [])]
                .filter((group) => group.visible === false)
                .map((group) => group.id);
            if (hiddenIds.length) findQuery.groupId = { $nin: hiddenIds };
        } else {
            const selected = [...(settings.salesGroups || []), ...(settings.serviceGroups || [])].find((group) => group.id === groupId);
            if (selected?.visible === false) findQuery._id = null;
        }
        const posts = await NoticePost.find(findQuery).sort({ order: 1, createdAt: -1 });
        res.status(200).send({
            success: true,
            settings: {
                noticeBoardType: settings.noticeBoardType,
                salesGroups: settings.salesGroups,
                serviceGroups: settings.serviceGroups,
            },
            posts,
        });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load notice board" });
    }
};

export const listNoticePosts = async (_req, res) => {
    try {
        const posts = await NoticePost.find().sort({ order: 1, createdAt: -1 });
        res.status(200).send({ success: true, posts });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to load posts" });
    }
};

export const createNoticePost = async (req, res) => {
    try {
        const post = await NoticePost.create({
            boardType: req.body.boardType,
            groupId: req.body.groupId,
            groupName: req.body.groupName,
            bannerType: req.body.bannerType || "Typing",
            text: req.body.text || "",
            imageUrl: req.body.imageUrl || "",
            videoUrl: req.body.videoUrl || "",
            visible: req.body.visible !== false,
            order: Number(req.body.order || 0),
        });
        res.status(201).send({ success: true, post });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Failed to create post" });
    }
};

export const updateNoticePost = async (req, res) => {
    try {
        const post = await NoticePost.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!post) return res.status(404).send({ success: false, message: "Post not found" });
        res.status(200).send({ success: true, post });
    } catch (error) {
        res.status(400).send({ success: false, message: error.message || "Failed to update post" });
    }
};

export const deleteNoticePost = async (req, res) => {
    try {
        const post = await NoticePost.findById(req.params.id);
        if (!post) return res.status(404).send({ success: false, message: "Post not found" });
        post.isDeleted = true;
        post.deletedAt = new Date();
        await post.save();
        res.status(200).send({ success: true, message: "Post deleted" });
    } catch (error) {
        res.status(500).send({ success: false, message: error.message || "Failed to delete post" });
    }
};
