import React, { useState, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { FiUsers, FiUserPlus, FiEdit3, FiTrash2, FiKey, FiSave, FiX } from "react-icons/fi";
import { currentUser, isAdminStore } from "../../stores/auth";
import { getUserDisplayName, getUserInitials, getUserGroupBadgeClasses } from "../../util/user-display";
import { getUserGroupDisplayName, USER_GROUPS, type UserInfo, type UserGroup } from "../../types/auth";
import { AuthService } from "../../lib/auth-service";
import { config } from "../../config";

interface AdminUserManagementProps {
  className?: string;
}

const AdminUserManagement: React.FC<AdminUserManagementProps> = ({ className = "" }) => {
  const user = useStore(currentUser);
  const isAdmin = useStore(isAdminStore);
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [editingGroup, setEditingGroup] = useState<UserGroup | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    username: "",
    password: "",
    first_name: "",
    last_name: "",
    user_group: USER_GROUPS.READ_ONLY_USER as UserGroup,
  });
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [resetPasswordUser, setResetPasswordUser] = useState<string | null>(null);
  const [passwordResetForm, setPasswordResetForm] = useState({
    password: "",
    confirmPassword: "",
  });

  // Initialize AuthService with backend URL
  const authService = new AuthService(config.backend.baseUrl);

  // Check if current user is admin
  if (!isAdmin) {
    return (
      <div
        className={`bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 ${className}`}
      >
        <div className="flex items-center">
          <FiUsers className="w-5 h-5 text-red-600 dark:text-red-400 mr-2" />
          <p className="text-red-800 dark:text-red-200 font-medium">Access Denied</p>
        </div>
        <p className="text-red-700 dark:text-red-300 text-sm mt-1">
          Administrator privileges required to access user management.
        </p>
      </div>
    );
  }

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);

      const userData = await authService.getUsers();
      setUsers(userData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch users");
    } finally {
      setLoading(false);
    }
  };

  const updateUserGroup = async (username: string, userGroup: UserGroup) => {
    try {
      await authService.updateUserGroup(username, userGroup);

      // Refresh users list
      await fetchUsers();
      setEditingUser(null);
      setEditingGroup(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user group");
    }
  };

  const deleteUser = async (username: string) => {
    if (!confirm(`Are you sure you want to delete user "${username}"? This action cannot be undone.`)) {
      return;
    }

    try {
      await authService.deleteUser(username);

      // Refresh users list
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user");
    }
  };

  const createUser = async () => {
    try {
      await authService.createUser(createForm);

      // Reset form and refresh users list
      setCreateForm({
        username: "",
        password: "",
        first_name: "",
        last_name: "",
        user_group: USER_GROUPS.READ_ONLY_USER,
      });
      setShowCreateForm(false);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  const resetUserPassword = async () => {
    try {
      if (!resetPasswordUser || !passwordResetForm.password) {
        return;
      }

      await authService.resetUserPassword(resetPasswordUser, passwordResetForm.password);

      // Reset form and close modal
      setPasswordResetForm({
        password: "",
        confirmPassword: "",
      });
      setShowPasswordReset(false);
      setResetPasswordUser(null);

      // Show success message by temporarily clearing any existing error
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    }
  };

  const handlePasswordReset = (username: string) => {
    setResetPasswordUser(username);
    setPasswordResetForm({
      password: "",
      confirmPassword: "",
    });
    setShowPasswordReset(true);
  };

  const handleCancelPasswordReset = () => {
    setShowPasswordReset(false);
    setResetPasswordUser(null);
    setPasswordResetForm({
      password: "",
      confirmPassword: "",
    });
  };

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setPasswordResetForm({
      password,
      confirmPassword: password,
    });
  };

  const isPasswordResetValid = () => {
    return passwordResetForm.password.length >= 8 && passwordResetForm.password === passwordResetForm.confirmPassword;
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleEditGroup = (username: string, currentGroup: UserGroup) => {
    setEditingUser(username);
    setEditingGroup(currentGroup);
  };

  const handleSaveGroup = () => {
    if (editingUser && editingGroup) {
      updateUserGroup(editingUser, editingGroup);
    }
  };

  const handleCancelEdit = () => {
    setEditingUser(null);
    setEditingGroup(null);
  };

  if (loading) {
    return (
      <div className={`bg-white dark:bg-gray-800 rounded-lg shadow p-6 ${className}`}>
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded w-1/4 mb-4"></div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-200 dark:bg-gray-700 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg shadow ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <FiUsers className="w-5 h-5 text-gray-600 dark:text-gray-400 mr-2" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">User Management</h2>
          </div>
          <button
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
          >
            <FiUserPlus className="w-4 h-4 mr-2" />
            Add User
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mx-6 mt-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <p className="text-red-800 dark:text-red-200 text-sm">{error}</p>
          <button
            onClick={() => setError(null)}
            className="mt-2 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-200 text-sm underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create User Form */}
      {showCreateForm && (
        <div className="mx-6 mt-4 bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Create New User</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Username *</label>
              <input
                type="text"
                value={createForm.username}
                onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                placeholder="Enter username"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Password *</label>
              <input
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                placeholder="Enter password"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">First Name</label>
              <input
                type="text"
                value={createForm.first_name}
                onChange={(e) => setCreateForm({ ...createForm, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                placeholder="Enter first name (optional)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Last Name</label>
              <input
                type="text"
                value={createForm.last_name}
                onChange={(e) => setCreateForm({ ...createForm, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                placeholder="Enter last name (optional)"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">User Group</label>
              <select
                value={createForm.user_group}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    user_group: e.target.value as UserGroup,
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
              >
                {Object.values(USER_GROUPS).map((group) => (
                  <option key={group} value={group}>
                    {getUserGroupDisplayName(group)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end space-x-3 mt-4">
            <button
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              onClick={createUser}
              disabled={!createForm.username || !createForm.password}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
            >
              Create User
            </button>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {showPasswordReset && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white">Reset Password</h3>
              <button
                onClick={handleCancelPasswordReset}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-4">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Reset password for user:{" "}
                <span className="font-medium text-gray-900 dark:text-white">@{resetPasswordUser}</span>
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  New Password *
                </label>
                <input
                  type="password"
                  value={passwordResetForm.password}
                  onChange={(e) =>
                    setPasswordResetForm({
                      ...passwordResetForm,
                      password: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                  placeholder="Enter new password (min 8 characters)"
                  minLength={8}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  value={passwordResetForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordResetForm({
                      ...passwordResetForm,
                      confirmPassword: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white"
                  placeholder="Confirm new password"
                />
                {passwordResetForm.confirmPassword &&
                  passwordResetForm.password !== passwordResetForm.confirmPassword && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">Passwords do not match</p>
                  )}
              </div>

              <div className="flex items-center justify-between">
                <button
                  onClick={generateRandomPassword}
                  className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200 underline"
                >
                  Generate Random Password
                </button>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {passwordResetForm.password.length < 8 && passwordResetForm.password.length > 0 && (
                    <span className="text-red-600 dark:text-red-400">Min 8 characters</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={handleCancelPasswordReset}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200"
              >
                Cancel
              </button>
              <button
                onClick={resetUserPassword}
                disabled={!isPasswordResetValid()}
                className="px-4 py-2 text-sm font-medium text-white bg-yellow-600 border border-transparent rounded-md hover:bg-yellow-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200"
              >
                Reset Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Users List */}
      <div className="p-6">
        {users.length === 0 ? (
          <div className="text-center py-8">
            <FiUsers className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500 dark:text-gray-400">No users found</p>
          </div>
        ) : (
          <div className="space-y-4">
            {users.map((userItem) => (
              <div
                key={userItem.username}
                className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-200 dark:border-gray-700"
              >
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {getUserInitials(userItem)}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{getUserDisplayName(userItem)}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">@{userItem.username}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-3">
                  <div>
                    {editingUser === userItem.username ? (
                      <div className="flex items-center space-x-2">
                        <select
                          value={editingGroup || userItem.user_group}
                          onChange={(e) => setEditingGroup(e.target.value as UserGroup)}
                          className="px-2 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                        >
                          {Object.values(USER_GROUPS).map((group) => (
                            <option key={group} value={group}>
                              {getUserGroupDisplayName(group)}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={handleSaveGroup}
                          className="p-1 text-green-600 hover:text-green-800 dark:text-green-400 dark:hover:text-green-200"
                        >
                          <FiSave className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          className="p-1 text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                        >
                          <FiX className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className={getUserGroupBadgeClasses(userItem)}>
                        {getUserGroupDisplayName(userItem.user_group)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleEditGroup(userItem.username, userItem.user_group)}
                      disabled={editingUser === userItem.username}
                      className={`p-2 rounded-lg transition-colors duration-200 ${
                        editingUser === userItem.username
                          ? "text-gray-400 dark:text-gray-600 cursor-not-allowed opacity-50"
                          : "text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700"
                      }`}
                      title={
                        editingUser === userItem.username ? "Finish editing to access other actions" : "Edit user group"
                      }
                    >
                      <FiEdit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handlePasswordReset(userItem.username)}
                      disabled={editingUser === userItem.username}
                      className={`p-2 rounded-lg transition-colors duration-200 ${
                        editingUser === userItem.username
                          ? "text-gray-400 dark:text-gray-600 cursor-not-allowed opacity-50"
                          : "text-yellow-600 hover:text-yellow-800 dark:text-yellow-400 dark:hover:text-yellow-200 hover:bg-yellow-50 dark:hover:bg-yellow-900/20"
                      }`}
                      title={
                        editingUser === userItem.username ? "Finish editing to access other actions" : "Reset password"
                      }
                    >
                      <FiKey className="w-4 h-4" />
                    </button>
                    {userItem.username !== user?.username ? (
                      <button
                        onClick={() => deleteUser(userItem.username)}
                        disabled={editingUser === userItem.username}
                        className={`p-2 rounded-lg transition-colors duration-200 ${
                          editingUser === userItem.username
                            ? "text-gray-400 dark:text-gray-600 cursor-not-allowed opacity-50"
                            : "text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-200 hover:bg-red-50 dark:hover:bg-red-900/20"
                        }`}
                        title={
                          editingUser === userItem.username ? "Finish editing to access other actions" : "Delete user"
                        }
                      >
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="p-2 w-8 h-8" aria-hidden="true">
                        {/* Invisible placeholder to maintain consistent spacing */}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminUserManagement;
