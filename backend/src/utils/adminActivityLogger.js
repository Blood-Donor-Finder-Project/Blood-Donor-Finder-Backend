
const logAdminActivity = async (
    client,
    adminId,
    actionType,
    affectedTable,
    affectedRecordId,
    description
) => {
    await client.query(
        `
        INSERT INTO admin_activity_logs (
            admin_id,
            action_type,
            affected_table,
            affected_record_id,
            description
        )
        VALUES ($1, $2, $3, $4, $5)
        `,
        [
            adminId,
            actionType,
            affectedTable,
            affectedRecordId,
            description
        ]
    );
};

module.exports = logAdminActivity;
